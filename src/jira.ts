import { digest } from './local-files.js'
import { requireTool } from './checks.js'
import { isRecord } from './json-input.js'
import { spawnSync } from 'node:child_process'
import { terminalWizard, type Wizard } from './wizard.js'

const methods = ['mcp', 'acli', 'mcp-acli'] as const
type Method = typeof methods[number]
export interface Jira { instance: string; method?: Method; accountHash?: string }

function origin(raw: string) {
  let url
  try { url = new URL(raw) } catch { throw new Error('Ingresá el origen HTTPS de Jira.') }
  if (url.protocol !== 'https:' || url.origin + '/' !== url.href)
    throw new Error('Ingresá solo el origen HTTPS de Jira.')
  return url.origin
}

// Conserva solo el origen HTTPS del tablero elegido.
export function boardOrigin(raw: string) {
  const url = URL.canParse(raw.trim()) ? new URL(raw.trim()) : undefined
  if (!url || !/^https:\/\//i.test(raw.trim()) || url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Pegá una URL HTTPS de Jira sin usuario ni contraseña.')
  return url.origin
}

// Define el sitio y el método de lectura del proyecto.
export async function chooseJira(ui: Wizard = terminalWizard, current?: Jira): Promise<Jira> {
  let previousSite: string | undefined
  if (current) {
    try { previousSite = origin(current.instance) } catch { /* Permite corregir un sitio anterior inválido. */ }
  }
  const raw = await ui.text({
    defaultValue: previousSite,
    message: 'Copiá y pegá la URL del tablero de Jira.',
    placeholder: 'https://equipo.atlassian.net/jira/software/projects/QA/boards/1',
    validate: value => {
      try { boardOrigin(value ?? '') } catch (err) { return (err as Error).message }
    }
  })
  const instance = boardOrigin(raw)
  const method = await ui.select({ message: '¿Cómo querés leer Jira?', initialValue: current?.method, options: [
    { value: 'mcp', label: 'MCP del asistente' }, { value: 'acli', label: 'ACLI' },
    { value: 'mcp-acli', label: 'MCP con ACLI si el conector no está disponible' }
  ] as const })
  if (method === 'acli') await requireTool('acli', ui)
  return { instance, method, ...(current?.instance === instance && current.accountHash ? { accountHash: current.accountHash } : {}) }
}

// Conserva el acceso MCP de los proyectos que aún no declaran un método.
export function methodOf(jira: Jira) {
  origin(jira.instance)
  const method = jira.method ?? 'mcp'
  if (!methods.includes(method)) throw new Error('Revisá el método con nexo jira configure.')
  return method
}

export function allowAcli(jira: Jira, reason?: string) {
  const method = methodOf(jira)
  if (!(method === 'acli' && reason === undefined || method === 'mcp-acli' && reason === 'mcp-unavailable'))
    throw new Error('El método configurado no permite esta consulta por ACLI.')
}

// ACLI necesita el perfil del sistema y su almacén de credenciales, no los secretos del proyecto.
export function acliEnvironment() {
  const system = /^(?:path|pathext|systemroot|windir|home|userprofile|appdata|localappdata|temp|tmp|tmpdir|xdg_(?:config|data|cache|runtime)_?(?:home|dir)?|dbus_session_bus_address|lang|lc_all|https?_proxy|no_proxy|ssl_cert_file|ssl_cert_dir)$/i
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => system.test(name)))
}

export class MissingJiraSession extends Error {
  constructor() { super('Falta una sesión válida de ACLI. Si OAuth no está disponible y tenés autorizado el API token, ejecutá nexo jira login en tu terminal.') }
}
const missingSession = /not (?:logged in|authenticated)|unauthenticated|no (?:active|authenticated) (?:account|session)|no accounts? (?:found|configured)|token (?:has )?expired|\b401\b/i

// Traduce los fallos de ACLI a indicaciones que no exponen la salida del proceso.
export function acli(args: string[]) {
  const p = spawnSync('acli', args, { encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024,
    windowsHide: true, env: acliEnvironment(), stdio: ['ignore', 'pipe', 'pipe'] })
  const code = (p.error as NodeJS.ErrnoException)?.code
  if (code === 'ENOENT') throw new Error('Instalá ACLI desde https://developer.atlassian.com/cloud/acli/guides/install-acli/.')
  if (code === 'ETIMEDOUT') throw new Error('ACLI superó el tiempo de espera. Revisá la conexión y retomá la misma historia.')
  if (p.error || p.status !== 0) {
    const detail = (p.stderr ?? '') + '\n' + (p.stdout ?? '')
    if (/403|forbidden|permission|access denied|consent/i.test(detail)) throw new Error('Acceso denegado. Revisá tus permisos.')
    if (/404|(?:issue|ticket|work item) not found/i.test(detail)) throw new Error('Historia inexistente o no visible. Revisá la clave y los permisos de la cuenta activa.')
    if (!p.error && args.join(' ') === 'jira auth status' && missingSession.test(detail)) throw new MissingJiraSession()
    if (/401|token (?:has )?expired/i.test(p.stderr ?? '')) throw new Error('La sesión venció. Revisá acli jira auth status y retomá la misma historia.')
    throw new Error('Falló ACLI. Revisá tu sesión con acli jira auth status.')
  }
  return p.stdout
}

// Verifica la cuenta y el sitio activos antes de usar ACLI.
export function checkSession(jira: Jira, run = acli) {
  const status = run(['jira', 'auth', 'status'])
  const sites = [...status.matchAll(/^[ \t]*Site:[ \t]*(\S+)[ \t]*\r?$/gmi)]
  const accounts = [...status.matchAll(/^[ \t]*Email:[ \t]*(\S+@\S+)[ \t]*\r?$/gmi)]
  const types = [...status.matchAll(/^[ \t]*Authentication Type:[ \t]*(\S+)[ \t]*\r?$/gmi)]
  if (!sites.length && !accounts.length && missingSession.test(status)) throw new MissingJiraSession()
  if (sites.length !== 1 || accounts.length !== 1 ||
      types.length !== 1 || !/^(oauth|api_token)$/i.test(types[0][1]))
    throw new Error('No pudimos verificar la sesión de ACLI. Revisá la cuenta, el sitio y el método de autenticación con acli jira auth status.')
  const site = sites[0][1]
  if (origin(site.includes('://') ? site : 'https://' + site) !== origin(jira.instance))
    throw new Error('El sitio activo de ACLI difiere del proyecto. Revisá acli jira auth switch.')
  const account = accounts[0][1].toLowerCase()
  if (jira.accountHash && digest(account) !== jira.accountHash) throw new Error('La cuenta activa de ACLI difiere de la configurada para este proyecto.')
  return account
}

// Contrasta la identidad solicitada y la sesión antes y después de leer el ticket.
export function readJira(jira: Jira, key: string, reason?: string, run = acli) {
  allowAcli(jira, reason)
  if (!/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(key)) throw new Error('Indicá la clave de Jira, por ejemplo QA-123.')
  const account = checkSession(jira, run)
  const output = run(['jira', 'workitem', 'view', key, '--fields', '*all', '--json'])
  let issue: unknown
  try { issue = JSON.parse(output) } catch { throw new Error('ACLI devolvió JSON inválido.') }
  if (!isRecord(issue) || issue.key !== key || !isRecord(issue.fields))
    throw new Error('La respuesta de Jira no coincide con la historia solicitada.')
  // ACLI usa la sesión activa y el campo self puede apuntar a un servicio interno.
  let after
  try { after = checkSession(jira, run) } catch (error) {
    if (error instanceof MissingJiraSession) throw new Error('La sesión venció durante la lectura. Retomá la historia después de verificar la cuenta.')
    throw error
  }
  if (after !== account)
    throw new Error('Cambió la cuenta activa de ACLI durante la consulta. Revisá acli jira auth status y volvé a intentar.')
  return { ...issue, url: origin(jira.instance) + '/browse/' + key }
}
