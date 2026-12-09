import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { jiraLogin } from '../src/jira-auth'
import { readJira } from '../src/jira'
import { wizard } from '../src/wizard'

vi.mock('node:child_process', { spy: true })
const instance = 'https://qa.example'
const email = 'tester@example.invalid'
const token = 'synthetic-acli-test-token'
const status = 'Site: qa.example\nEmail: ' + email + '\nAuthentication Type: api_token'
const privateEnv = '.nexo/local/.env'
let root: string
let session: string
let loginCode: number
let refuse = ''
let privatePermissions = true
const questions: string[] = []
const ui = wizard({ note() {}, async ask(q) {
  questions.push(q.message)
  return !refuse || !q.message.includes(refuse)
} })
function git(...args: string[]) { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }) }
async function configure(method = 'acli') {
  await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode: 'libre', assistants: ['codex'], integrations: { jira: { method, instance } } }))
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nexo-jira-auth-'))
  await mkdir(join(root, '.nexo/local'), { recursive: true })
  await writeFile(join(root, '.nexo/local/.gitignore'), '*\n')
  await configure()
  refuse = ''
  questions.length = 0
  session = ''
  loginCode = 0
  privatePermissions = true
  vi.stubEnv('JIRA_API_TOKEN', token)
  vi.stubEnv('UNRELATED_SECRET', 'unused')
  const original = (await vi.importActual<typeof import('node:child_process')>('node:child_process')).spawnSync
  vi.mocked(spawnSync).mockImplementation(((cmd: string, args: string[], opts: Parameters<typeof spawnSync>[2]) => {
    if (cmd.endsWith('powershell.exe')) return { status: privatePermissions ? 0 : 1 }
    if (cmd === 'git' || cmd === 'acli') {
      expect(opts?.env).not.toHaveProperty('JIRA_API_TOKEN')
      expect(opts?.env).not.toHaveProperty('UNRELATED_SECRET')
    }
    if (cmd !== 'acli') return original(cmd, args, opts)
    expect(args.join(' ')).not.toContain(token)
    if (args[2] === 'status') return session ? { status: 0, stdout: session } : { status: 1, stderr: 'not authenticated' }
    if (args[2] === 'view') return { status: 0, stdout: JSON.stringify({ key: 'QA-1', fields: {} }) }
    expect(args).toEqual(['jira', 'auth', 'login', '--site', 'qa.example', '--email', email, '--token'])
    expect(opts?.input).toBe(token + '\n')
    expect(opts?.stdio).toEqual(['pipe', 'ignore', 'ignore'])
    if (!loginCode) session = status
    return { status: loginCode, stdout: token, stderr: token }
  }) as typeof spawnSync)
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

test('prepara solo lo faltante, exige consentimiento global y verifica la identidad al retomar', async () => {
  const path = join(root, privateEnv)
  const before = 'OTHER=conservar\r\nJIRA_EMAIL=' + email
  await writeFile(path, before, { mode: 0o600 })
  for (let i = 0; i < 2; i++) await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('Completá JIRA_EMAIL')
  expect(await readFile(path, 'utf8')).toBe(before + '\r\nJIRA_API_TOKEN=\r\n')
  await writeFile(path, before + '\r\nJIRA_API_TOKEN=' + token)
  refuse = 'global'
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('cancelada')
  expect(session).toBe('')
  refuse = ''
  loginCode = 1
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('vigencia del token')
  loginCode = 0
  const bound = await jiraLogin(root, undefined, ui)
  expect(readJira(bound, 'QA-1').url).toBe(instance + '/browse/QA-1')
  questions.length = 0
  await jiraLogin(root, undefined, ui)
  expect(questions).toEqual([])
  session = status.replace(email, 'otra@example.invalid')
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('cuenta activa')
  const config = await readFile(join(root, '.nexo/config.yaml'), 'utf8')
  expect(config).not.toContain(email)
  expect(config).not.toContain(token)
})

test('confirma una exclusión específica, conserva reglas y bloquea archivos versionados', async () => {
  git('init', '-q')
  await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --env-file=.env.qa test.js' } }))
  await writeFile(join(root, '.gitignore'), 'dist/\n')
  refuse = '.gitignore'
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('cancelada')
  await expect(readFile(join(root, '.env.qa'))).rejects.toThrow()
  refuse = ''
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('Completá')
  expect(await readFile(join(root, '.gitignore'), 'utf8')).toBe('dist/\n/.env.qa\n')
  git('add', '-f', '.env.qa')
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('versionado')
})

test('un rechazo, una sesión de otro sitio y MCP sin alternativa detienen el flujo', async () => {
  await configure('mcp')
  await expect(jiraLogin(root, 'mcp-unavailable', ui)).rejects.toThrow('método')
  await configure('mcp-acli')
  await expect(jiraLogin(root, 'denied', ui)).rejects.toThrow('método')
  session = status.replace('Site: qa.example', 'Site: otro.example')
  await expect(jiraLogin(root, 'mcp-unavailable', ui)).rejects.toThrow('sitio activo')
  expect(questions).toEqual([])
  session = ''
  refuse = 'OAuth'
  await expect(jiraLogin(root, 'mcp-unavailable', ui)).rejects.toThrow('cancelada')
  await expect(readFile(join(root, privateEnv))).rejects.toThrow()
})

test('bloquea permisos de archivo abiertos antes de solicitar valores', async () => {
  const path = join(root, privateEnv)
  await writeFile(path, 'OTHER=conservar\n')
  if (process.platform === 'win32') privatePermissions = false
  else await chmod(path, 0o644)
  await expect(jiraLogin(root, undefined, ui)).rejects.toThrow('Restringí el acceso')
  expect(await readFile(path, 'utf8')).toBe('OTHER=conservar\n')
  expect(session).toBe('')
})

test('el vencimiento después de leer descarta el resultado sin otro login', () => {
  const run = vi.fn().mockReturnValueOnce(status).mockReturnValueOnce('{"key":"QA-1","fields":{}}')
    .mockReturnValueOnce('not authenticated')
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, run)).toThrow('venció durante la lectura')
  expect(run).toHaveBeenCalledTimes(3)
})
