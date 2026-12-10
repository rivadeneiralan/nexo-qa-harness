import { afterEach, expect, test, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { withEngram } from '../src/engram-mcp'
import { run } from '../src/commands'
import { diagnose } from '../src/doctor'
import { init } from '../src/init'
import { nodeCheck, toolCheck, preflight } from '../src/checks'
import { wizard } from '../src/wizard'

vi.mock('node:child_process', { spy: true })
vi.mock('../src/engram-mcp', () => ({ release: '3.7.2', withEngram: vi.fn(async () => {}) }))
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks() })

function binaries(version = '3.7.2', absent: string[] = []) {
  vi.mocked(spawnSync).mockImplementation((command, args) => {
    const options = Array.isArray(args) ? args : []
    const stdout = options[0] === 'version' ? 'engram ' + version : '  mcp [--tools=PROFILE] [--project NAME]'
    return { stdout, status: absent.includes(options[0]) ? 1 : 0 } as ReturnType<typeof spawnSync>
  })
}

test('clasifica Node y los ejecutables según el alcance elegido', () => {
  binaries('3.7.2', ['git','acli'])
  expect(nodeCheck('20.18.1').status).toBe('block')
  expect(nodeCheck('22.12.0').status).toBe('ok')
  expect(nodeCheck('23.0.0').status).toBe('block')
  expect(toolCheck('git').status).toBe('warn')
  expect(toolCheck('git', true).status).toBe('block')
  expect(toolCheck('acli', true).status).toBe('block')
})

test.each([false, true])('Seed sin Git solo bloquea si se elige inicializarlo · %s', async createGit => {
  binaries('3.7.2', ['git'])
  const root = await mkdtemp(join(tmpdir(), 'nexo-sin-git-'))
  const answers = ['seed', ['codex'], 'pytest', 'current', createGit ? 'git' : 'current',
    ...(createGit ? ['cancel'] : [[], '', true])]
  try {
    const result = init(root, wizard({ note() {}, async ask() { return answers.shift() } }))
    if (createGit) {
      await expect(result).rejects.toThrow('cancelada')
      expect(await readdir(root)).toEqual([])
    } else {
      await expect(result).resolves.toContain('Nexo está listo')
      expect(await readdir(root)).toContain('pytest.ini')
      const report = await diagnose('test', root)
      expect(report.checks.find(c => c.id === 'tool.git')?.status).not.toBe('block')
    }
    expect(answers).toEqual([])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test.each([
  { absent: ['claude'], available: ['codex'], message: 'Podés trabajar con Codex.' },
  { absent: ['codex'], available: ['claude'], message: 'Podés trabajar con Claude Code.' },
  { absent: ['codex', 'claude'], available: [], message: 'Falta un asistente para continuar.' }
])('reconoce los asistentes con $absent ausente', async ({ absent, available, message }) => {
  binaries('3.7.2', absent)
  const result = await preflight()
  expect(result.availableHosts).toEqual(available)
  expect(result.checks).toContainEqual(expect.objectContaining({
    id: 'hosts.available', status: available.length ? 'ok' : 'block', message
  }))
  expect(toolCheck('claude', true).status).toBe(absent.includes('claude') ? 'block' : 'ok')
})

test.each(['versión', 'protocolo'])('el preflight bloquea por %s y vuelve a comprobar antes del modo', async failure => {
  binaries(failure === 'versión' ? '1.0.0' : '3.7.2')
  if (failure === 'protocolo') vi.mocked(withEngram).mockRejectedValueOnce(new Error('Engram no respondió por MCP.'))
  const root = await mkdtemp(join(tmpdir(), 'nexo-retry-'))
  const prompts: string[] = []
  try {
    const ui = wizard({
      note() {},
      async ask(q) {
        prompts.push(q.message)
        if (prompts.length === 1) { binaries(); return 'retry' }
        throw new Error('Fin de la prueba')
      }
    })
    await expect(init(root, ui)).rejects.toThrow('Fin de la prueba')
    expect(prompts).toEqual(['Resolvé el bloqueo para continuar.', '¿Cómo querés trabajar en este proyecto?'])
    expect(await readdir(root)).toEqual([])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('doctor produce JSON y texto sin datos privados con proyectos nuevos, inválidos y en conflicto', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-doctor-'))
  const secret = 'credencial-sintetica-privada'
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  binaries('3.7.2', ['git','claude','acli'])
  try {
    const fresh = JSON.parse(await run(['doctor', '--json']))
    expect(fresh).toMatchObject({ schemaVersion: 1, initialization: 'not-initialized', status: 'needs-action' })
    expect(fresh.checks).toContainEqual(expect.objectContaining({ id: 'seed.catalog', status: 'ok' }))
    expect(await run(['doctor'])).toContain('Catálogo oficial disponible')
    expect(await readdir(root)).toEqual([])
    await writeFile(join(root,'.env'), 'API_TOKEN=' + secret)
    await mkdir(join(root,'.nexo'))
    await writeFile(join(root,'.nexo/config.yaml'), 'mode: [' + secret)
    const invalid = JSON.parse(await run(['doctor','--verbose','--json']))
    expect(invalid.initialization).toBe('invalid')
    expect(invalid.status).toBe('blocked')
    expect(JSON.stringify(invalid)).not.toContain(secret)
    expect(await run(['doctor'])).not.toContain(secret)
    await writeFile(join(root,'.nexo/config.yaml'), 'mode: libre\nassistants: [codex]')
    const withoutMemory = JSON.parse(await run(['doctor','--json']))
    expect(withoutMemory.checks).toContainEqual(expect.objectContaining({
      id: 'memory.registration', status: 'block', message: 'Falta configurar Engram para consultar y guardar las reglas de este proyecto.',
      action: 'Ejecutá nexo memory enable para configurar la conexión de este proyecto.'
    }))
    await rm(join(root,'.nexo/config.yaml'))
    await init(root, wizard({ note() {}, async ask(q) {
      if (q.kind === 'select') return q.options.some(o => o.value === 'libre') ? 'libre' : 'current'
      if (q.kind === 'multiselect') return q.required ? ['codex'] : []
      return q.kind === 'confirm' ? true : ''
    } }))
    const valid = await diagnose('test',root)
    expect(valid).toMatchObject({ initialization: 'initialized', status: 'ok' })
    expect(valid.checks).toContainEqual(expect.objectContaining({ id: 'hosts.authentication', status: 'not-checked' }))
    expect(new Set(valid.checks.map(c => c.id)).size).toBe(valid.checks.length)
    await writeFile(join(root,'.nexo/hosts/codex.md'), secret)
    const yaml = join(root,'.nexo/config.yaml')
    const original = await readFile(yaml, 'utf8')
    await writeFile(yaml, original.replace('  local: true', '  local: true\n  jira: { instance: "https://qa:' + secret + '@example.invalid", method: mcp }'))
    const before = await readFile(yaml)
    for (const args of [['--verbose'], ['--verbose','--json']]) {
      const output = await run(['doctor', ...args])
      expect(output).not.toContain(secret)
      expect(output).toContain('Conflicto')
      if (args.includes('--json')) expect(JSON.parse(output).status).toBe('blocked')
    }
    expect(await readFile(yaml)).toEqual(before)
    expect(await readFile(join(root,'.nexo/hosts/codex.md'),'utf8')).toBe(secret)
  } finally { await rm(root, { recursive: true, force: true }) }
})
