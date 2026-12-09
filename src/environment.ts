import { parseEnv } from 'node:util'
import { isEnvFile, privateEnv } from './project-signals.js'
import { localFile } from './local-files.js'
import { redact } from './redact.js'

interface Environment { name: string; scope: string; window?: string }
// Verifica el alcance de pruebas y la ventana UTC autorizada.
export async function checkEnvironment(root: string, name: string, at = new Date()) {
  if (!name.trim() || /(?:^|[\s._-])(?:prod|prd|production|producci[oó]n)(?:$|[\s._-])/i.test(name)) throw new Error('Elegí un ambiente de pruebas autorizado.')
  const raw = await localFile(root, '.nexo/local/environments.json')
  if (!raw) return { name, scope: 'Confirmá el alcance de esta ejecución con el QA.' }
  const list: Environment[] = JSON.parse(raw.toString())
  const env = list.find(e => e.name === name)
  if (!env || !env.scope.trim()) throw new Error('El ambiente está fuera del alcance autorizado. Revisalo con nexo setup.')
  if (env.window) {
    const [from, to] = env.window.split('-')
    const now = at.toISOString().slice(11, 16)
    const valid = /^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/.test(env.window)
    if (!valid || !(from < to ? now >= from && now < to : from > to && (now >= from || now < to))) throw new Error('El ambiente está fuera de la ventana UTC autorizada.')
  }
  return env
}

// Comprueba el destino y las condiciones de acceso antes de usar el navegador.
export function checkBrowserAccess(input: Record<string,unknown>) {
  if (input.channel !== 'browser') return
  if (typeof input.url !== 'string' || !URL.canParse(input.url)) throw new Error('¿Cuál es la URL del ambiente de prueba autorizado para este caso?')
  const url = new URL(input.url)
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Indicá una URL web de prueba sin credenciales.')
  if (input.connected !== true) throw new Error('Verificá la conectividad al ambiente. Si requiere VPN, conectate y retomá el caso.')
  if (typeof input.loginRequired !== 'boolean') throw new Error('¿El recorrido requiere iniciar sesión? Confirmá el mecanismo de acceso del ambiente.')
  if (input.loginRequired !== false && input.sessionReady !== true)
    throw new Error('Iniciá sesión directamente en el navegador autorizado. Completá SSO o MFA allí y avisá cuando puedas retomar.')
  if (input.roleRequired === true && input.roleConfirmed !== true)
    throw new Error('Confirmá que la sesión tiene el rol de prueba necesario para este caso.')
}

function sensitive(key: string) {
  return /PASS|SECRET|TOKEN|CREDENTIAL|API_KEY|DATABASE|DB_URL|DSN|CONNECTION|PRIVATE_KEY|BASE_URL|PGURI/i.test(key)
}

// Prepara el filtro de valores privados usando la configuración local.
export async function localRedactor(root: string) {
  const secrets = new Set<string>()
  const stored = await localFile(root, '.nexo/local/capabilities.json')
  const config = stored && JSON.parse(stored.toString()).configuration
  const names = new Set<string>(config?.required ?? [])
  const files = new Set<string>(['.env', privateEnv, ...(config?.loaders ?? []), ...(config?.mechanisms ?? []).filter(isEnvFile)])
  for (const file of files) {
    if (!isEnvFile(file)) continue
    const data = await localFile(root, file)
    if (!data) continue
    for (const [key, value] of Object.entries(parseEnv(data.toString()))) {
      names.add(key)
      if (value && (sensitive(key) || key === 'JIRA_EMAIL')) secrets.add(value)
    }
  }
  const example = await localFile(root, '.env.example')
  if (example) for (const key of Object.keys(parseEnv(example.toString()))) names.add(key)
  for (const key of names) if (sensitive(key) && process.env[key]) secrets.add(process.env[key]!)
  return (value: string) => {
    let clean = redact(value)
    for (const secret of secrets) clean = clean.replaceAll(secret, '[reservado]')
    return clean
  }
}

// Filtra valores privados antes de conservar texto del proyecto.
export async function sanitizeLocal(root: string, text: string) {
  return (await localRedactor(root))(text)
}

// Protege también los valores de texto anidados en datos estructurados.
export async function sanitized<T>(root: string, value: T): Promise<T> {
  const clean = await localRedactor(root)
  const json = JSON.stringify(value, (key, field) => {
    if (/^(?:access_token|refresh_token|password|authorization|cookie|api_key|secret)$/i.test(key)) return '[reservado]'
    return typeof field === 'string' ? clean(field) : field
  })
  return JSON.parse(json)
}
