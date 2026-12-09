import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { parseDocument } from 'yaml'
import { inventory } from './capabilities.js'
import { appendVariables, excluded, hasGitIndex, trackedEnv } from './env-preparation.js'
import { applyPlan, statIfPresent } from './install.js'
import { acliEnvironment, allowAcli, checkSession, MissingJiraSession, readJira, type Jira } from './jira.js'
import { digest, localFile } from './local-files.js'
import { configName, readProject } from './project.js'
import { isEnvFile, privateEnv } from './project-signals.js'
import { terminalWizard, type Wizard } from './wizard.js'

const keys = ['JIRA_EMAIL', 'JIRA_API_TOKEN'] as const
const tokenPage = 'https://id.atlassian.com/manage-profile/security/api-tokens'

// Verifica los permisos efectivos del archivo existente antes de pedir o usar credenciales.
function privateWindowsFile(path: string) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$acl = Get-Acl -LiteralPath $env:NEXO_ENV_PATH',
    '$sid = [Security.Principal.SecurityIdentifier]',
    "$trusted = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')",
    'if ($acl.GetOwner($sid).Value -notin $trusted) { exit 1 }',
    'foreach ($ace in $acl.GetAccessRules($true, $true, $sid)) { if ($ace.AccessControlType -eq "Allow" -and $ace.IdentityReference.Value -notin $trusted) { exit 1 } }',
    'if (-not $acl.GetSecurityDescriptorSddlForm("Access").Contains("(A;")) { exit 1 }'
  ].join('\n')
  const systemRoot = process.env.SystemRoot
  if (!systemRoot) return false
  return spawnSync(join(systemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { SystemRoot: systemRoot, NEXO_ENV_PATH: path }, stdio: 'ignore', windowsHide: true, timeout: 5000
  }).status === 0
}

async function verifyPrivate(root: string, file: string) {
  const path = join(root, file)
  const stat = await statIfPresent(path)
  if (stat && (!stat.isFile() || stat.nlink !== 1 || (process.platform === 'win32'
    ? !privateWindowsFile(path) : stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0)))
    throw new Error('Restringí el acceso a ' + file + ' a tu cuenta antes de completar o usar las credenciales.')
}

async function credentialsFile(root: string, ui: Wizard) {
  const git = await hasGitIndex(root)
  let file = privateEnv
  if (git) {
    const { configuration } = await inventory(root)
    const candidates = configuration.loaders.filter(isEnvFile)
    if (candidates.length > 1) file = await ui.select({ message: '¿Qué archivo local querés usar para Jira?',
      options: [...new Set([...candidates, privateEnv])].map(value => ({ value, label: value })) })
    else file = candidates[0] ?? (configuration.dotenv ? '.env' : privateEnv)
    if (trackedEnv(root, file))
      throw new Error(file + ' está versionado. Resolvé su protección con el equipo y retomá el login.')
  }
  if (!await excluded(root, file)) {
    const ignore = git ? '.gitignore' : '.nexo/local/.gitignore'
    const rule = git ? '/' + file : '*'
    if (!await ui.confirm({ message: '¿Querés agregar ' + rule + ' a ' + ignore + ' para proteger ' + file + '?', initialValue: false }))
      throw new Error('Operación cancelada.')
    const old = await localFile(root, ignore)
    const before = old?.toString() ?? ''
    if (old && !old.equals(Buffer.from(before))) throw new Error('Revisá la codificación de ' + ignore + ' antes de agregar la exclusión.')
    const eol = before.includes('\r\n') ? '\r\n' : '\n'
    const after = before + (before && !before.endsWith('\n') ? eol : '') + rule + eol
    await applyPlan(root, new Map([[ignore, after]]), old ? new Map([[ignore, old]]) : undefined)
    if (!await excluded(root, file)) throw new Error('Verificá la exclusión efectiva de ' + file + ' antes de continuar.')
  }
  return file
}

// El token solo llega por stdin. ACLI puede incluir datos de cuenta en ambas salidas.
function login(site: string, email: string, token: string) {
  const result = spawnSync('acli', ['jira', 'auth', 'login', '--site', new URL(site).host, '--email', email, '--token'], {
    env: acliEnvironment(), input: token + '\n', stdio: ['pipe', 'ignore', 'ignore'], timeout: 30000, windowsHide: true
  })
  if (result.error || result.status !== 0)
    throw new Error('ACLI no pudo iniciar sesión. Revisá localmente la vigencia del token y los permisos para ese sitio.')
}

export async function jiraLogin(root: string, reason?: string, ui: Wizard = terminalWizard) {
  const project = await readProject(root)
  const jira = project?.config.integrations?.jira
  if (!project || !jira?.instance) throw new Error('Configurá Jira con nexo jira configure.')
  allowAcli(jira, reason)
  try { checkSession(jira); return jira }
  catch (error) { if (!(error instanceof MissingJiraSession)) throw error }
  if (ui === terminalWizard && (!process.stdin.isTTY || !process.stdout.isTTY))
    throw new Error('Abrí una terminal interactiva para confirmar la autenticación de ACLI.')
  if (!await ui.confirm({ message: 'Si OAuth no está disponible, ¿tenés autorización y querés usar un API token de Atlassian?', initialValue: false }))
    throw new Error('Operación cancelada.')

  const file = await credentialsFile(root, ui)
  await verifyPrivate(root, file)
  const raw = await localFile(root, file)
  const values = parseEnv(raw?.toString() ?? '')
  const absent = keys.filter(name => !Object.hasOwn(values, name))
  if (absent.length) await appendVariables(root, file, raw, absent)
  await verifyPrivate(root, file)
  if (!await excluded(root, file)) throw new Error('Verificá la exclusión de ' + file + '.')
  if (keys.some(key => !values[key]?.trim()))
    throw new Error('Completá JIRA_EMAIL y JIRA_API_TOKEN localmente en ' + file + ' y retomá la misma historia. Podés generar el token en ' + tokenPage)
  const email = values.JIRA_EMAIL!.trim()
  const token = values.JIRA_API_TOKEN!
  if (!/^[^\s@-][^\s@]*@[^\s@]+$/.test(email) || /[\x00-\x1f\x7f]/.test(email) || /[\s\x00-\x1f\x7f]/.test(token))
    throw new Error('Revisá el formato del email y el token en el archivo privado.')
  const accountHash = digest(email.toLowerCase())
  const change = jira.accountHash && jira.accountHash !== accountHash ? 'vincular la nueva cuenta al proyecto y cambiar' : 'cambiar'
  if (!await ui.confirm({ message: 'ACLI usa el perfil global de tu usuario. ¿Autorizás ' + change + ' su sesión para ' + jira.instance + '?', initialValue: false }))
    throw new Error('Operación cancelada.')
  await verifyPrivate(root, file)
  if (!await excluded(root, file) || !(await localFile(root, file))?.equals(raw!))
    throw new Error('Cambió el archivo privado o su protección. Volvé a revisar el login.')
  const bound = { ...jira, accountHash }
  let needsLogin = true
  try { checkSession(bound); needsLogin = false }
  catch (error) { if (!(error instanceof MissingJiraSession)) throw error }

  // Vinculá la cuenta antes del login para bloquear otra identidad incluso si falla el proceso.
  const doc = parseDocument(project.raw.toString())
  doc.setIn(['integrations', 'jira', 'accountHash'], accountHash)
  await applyPlan(root, new Map([[configName, doc.toString()]]), new Map([[configName, project.raw]]))
  if (needsLogin) login(jira.instance, email, token)
  checkSession(bound)
  return bound
}

export async function readProjectJira(root: string, jira: Jira, key: string, reason?: string) {
  try { return readJira(jira, key, reason) }
  catch (error) {
    if (!(error instanceof MissingJiraSession)) throw error
    if (!process.stdin.isTTY || !process.stdout.isTTY)
      throw new Error('Falta una sesión válida. Ejecutá nexo jira login' + (reason ? ' ' + reason : '') + ' en tu terminal y retomá ' + key + '.')
  }
  const bound = await jiraLogin(root, reason)
  if (bound.instance !== jira.instance || bound.method !== jira.method) throw new Error('Cambió la configuración de Jira. Retomá la historia.')
  return readJira(bound, key, reason)
}
