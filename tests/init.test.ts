vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareEngram: async () => '3.7.2', prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import * as prompts from '@clack/prompts'
import { version } from '../src/project'
import { update } from '../src/update'
import { browserSetup } from '../src/web-setup'
import { setTimeout as delay } from 'node:timers/promises'
import { init } from '../src/init'
import { discover } from '../src/discovery'

vi.mock('../src/seeds', async importOriginal => {
  const original = await importOriginal<typeof import('../src/seeds')>()
  return { ...original, collectSeed: (choose: Parameters<typeof original.collectSeed>[0]) => original.collectSeed(choose, repo) }
})

vi.mock('@clack/prompts', { spy: true })
let temp: string, repo: string, root: string
function git(...args: string[]) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=Nexo', '-c', 'user.email=test@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim()
}

function chooseSeed() {
  return vi.mocked(prompts.select).mockResolvedValueOnce('seed')
}

beforeEach(async () => {
  temp = await realpath(await mkdtemp(join(tmpdir(), 'nexo-test-')))
  repo = join(temp, 'nexo-qa-seeds')
  root = join(temp, 'project')
  vi.stubEnv(process.platform === 'win32' ? 'APPDATA' : 'XDG_CONFIG_HOME', temp)
  await mkdir(root)
  await cp('examples/nexo-qa-seeds', repo, { recursive: true })
  await mkdir(join(repo, 'nueva'))
  await writeFile(join(repo, 'nueva', 'nuevo.txt'), 'contenido')
  const catalog = join(repo, 'catalog.yaml')
  await writeFile(catalog, (await readFile(catalog, 'utf8')) + '\n  - {id: nueva, name: Nueva, path: nueva}\n')
  git('init', '-q')
  await mkdir(join(temp, 'nexo'))
  await writeFile(join(temp, 'nexo/config.json'), 'configuración legada ilegible')
  vi.mocked(prompts.select).mockResolvedValue('current')
  vi.mocked(prompts.multiselect).mockResolvedValue(['codex'])
  vi.mocked(prompts.text).mockResolvedValue('')
  vi.mocked(prompts.confirm).mockResolvedValue(true)
})

afterEach(async () => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  await rm(temp, { recursive: true, force: true })
})

test.each([
  ['technologies', 'Python'], ['technologies', ['Python', ' ']], ['technologies', [2]],
  ['description', '  '], ['description', null], ['description', ['texto']]
])('valida %s en todo el catálogo antes de elegir', async (field, value) => {
  const catalog = join(repo, 'catalog.yaml')
  const invalid = { id: 'invalida', name: 'Inválida', path: 'nueva', [String(field)]: value }
  await writeFile(catalog, (await readFile(catalog, 'utf8')) + '  - ' + JSON.stringify(invalid) + '\n')
  const select = chooseSeed()
  await expect(init(root)).rejects.toThrow(String(field) + ' de invalida')
  expect(select).toHaveBeenCalledTimes(1)
  expect(await readdir(root)).toEqual([])
})

test('cancelar la selección conserva el proyecto y la configuración global legada', async () => {
  chooseSeed().mockResolvedValueOnce(prompts.CANCEL_SYMBOL)
  await expect(init(root)).rejects.toThrow('cancelada')
  expect(await readFile(join(temp, 'nexo/config.json'), 'utf8')).toBe('configuración legada ilegible')
  expect(await readdir(root)).toEqual([])
})

test.each(['pytest', 'playwright', 'mobile', 'nueva'])('Seed copia solo %s y registra la versión de Nexo', async id => {
  chooseSeed().mockImplementationOnce(async options => {
    expect(options.options.map(o => o.value)).toContain(id)
    const option = options.options.find(o => o.value === id)
    if (id === 'nueva') expect(option?.hint).toBeFalsy()
    if (id === 'pytest') expect(option?.hint).toContain('Python, Pytest, Requests · Validá APIs')
    return id
  })
  await init(root)
  const config = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
  expect(config.seed).toMatchObject({ id, nexoVersion: version })
  for (const field of ['repository', 'ref', 'commit']) expect(config.seed).not.toHaveProperty(field)
  if (id === 'nueva') {
    expect(config.seed).not.toHaveProperty('technologies')
    expect(config.seed).not.toHaveProperty('description')
  }
  expect(config.discovery).toEqual(await discover(root, new Map()))
  const testingContext = await readFile(join(root, '.nexo/context/testing.md'), 'utf8')
  if (id === 'nueva') expect(testingContext).not.toContain('](../../')
  else {
    expect(testingContext).toContain('(../../testing.md)')
    expect(await readFile(join(root, 'README.md'), 'utf8')).toContain('(testing.md)')
    expect(await readFile(join(root, 'testing.md'), 'utf8')).toBe(await readFile(join(repo, id, 'testing.md'), 'utf8'))
  }
  if (id === 'playwright') {
    const harness = JSON.parse(await readFile('package.json', 'utf8'))
    const seed = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
    expect(seed.engines.node).toBe(harness.engines.node)
  }
  const expected = (await readdir(join(repo, id))).map(name => name === '.gitignore.template' ? '.gitignore' : name)
  expect((await readdir(root)).sort()).toEqual([...expected, '.engram', '.nexo', '.agents', '.codex', 'AGENTS.md'].sort())
})

test('el configurador web ofrece el catálogo completo y aplica una plantilla nueva', async () => {
  await writeFile(join(repo, 'nueva', 'README.md'), 'Guía del equipo')
  let open!: (url: string) => void
  const ready = new Promise<string>(resolve => { open = resolve })
  const done = browserSetup('init', ui => init(root, ui), open)
  const url = new URL(await ready)
  const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin, 'Content-Type': 'application/json' }
  const post = (path: string, body: object) => fetch(url.origin + path, { headers, method: 'POST', body: JSON.stringify(body) })
  const answers = ['0', ['0'], '', '0', '0', [], '', true]
  for (let step = 0; step <= answers.length;) {
    const state = await fetch(url.origin + '/state', { headers }).then(r => r.json())
    if (state.final) {
      expect(step).toBe(answers.length)
      expect(state.final.failed).toBe(false)
      await post('/received', {})
      break
    }
    if (!state.question || state.step <= step) { await delay(15); continue }
    expect(state.question.message).not.toMatch(/URL Git|rama, tag|¿Qué catálogo/)
    if (state.question.message.includes('Qué plantilla')) {
      const options: { value: string; label: string; hint?: string }[] = state.question.options
      expect(options.map(o => o.label)).toEqual(expect.arrayContaining(['Backend QA', 'Full Stack QA', 'Mobile QA', 'Nueva']))
      expect(options.find(o => o.label === 'Backend QA')?.hint).toContain('Validá APIs')
      answers[step] = options.find(o => o.label === 'Nueva')!.value
    }
    expect((await post('/answer', { id: state.step, value: answers[step++] })).status).toBe(204)
  }
  expect(await done).toContain('Nexo está listo')
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('contenido')
  expect(await readFile(join(root, '.nexo/context/testing.md'), 'utf8')).toContain('(../../README.md)')
})

test('el configurador web explica y crea el destino de QA funcional', async () => {
  const parent = join(temp, 'Mis proyectos QA')
  await mkdir(parent)
  const target = join(parent, 'Mi producto')
  let open!: (url: string) => void
  const ready = new Promise<string>(resolve => { open = resolve })
  const done = browserSetup('init', ui => init(root, ui), open)
  const url = new URL(await ready)
  const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin, 'Content-Type': 'application/json' }
  const post = (path: string, body: object) => fetch(url.origin + path, { headers, method: 'POST', body: JSON.stringify(body) })
  const answers = ['2', ['0'], '2', 'Mi producto', parent, [], '', true]
  let step = 0
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    const state = await fetch(url.origin + '/state', { headers }).then(r => r.json())
    if (state.final) {
      expect(state.final.failed).toBe(false)
      expect(state.final.message).toContain(target)
      expect(step).toBe(answers.length)
      await post('/received', {})
      break
    }
    if (!state.question || state.step <= step) { await delay(15); continue }
    if (step === 2) {
      expect(state.question.options.map((o: { label: string }) => o.label)).toContain('Crear una carpeta de trabajo nueva')
      expect(JSON.stringify(state.notes)).toContain('historias, casos, hallazgos, resultados y avances')
    }
    if (step === 4) expect(state.question.browseFolders).toBe(true)
    expect(await readdir(parent)).toEqual([])
    expect((await post('/answer', { id: state.step, value: answers[step++] })).status).toBe(204)
  }
  expect(await done).toContain(target)
  expect(await readdir(root)).toEqual([])
  expect(await readdir(target)).not.toContain('.git')
  expect(parse(await readFile(join(target, '.nexo/config.yaml'), 'utf8')).mode).toBe('libre')
}, 12000)

test('colisión y cancelación conservan el destino', async () => {
  chooseSeed().mockResolvedValueOnce('nueva')
  vi.mocked(prompts.confirm).mockResolvedValueOnce(false)
  await expect(init(root)).rejects.toThrow('cancelada')
  expect(await readdir(root)).toEqual([])
  await writeFile(join(root, 'nuevo.txt'), 'original')
  chooseSeed().mockResolvedValueOnce('nueva')
  await expect(init(root)).rejects.toThrow('Colisión')
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('original')
  expect(await readdir(root)).toEqual(['nuevo.txt'])
})

test('catálogo inválido y fuente inaccesible conservan el destino', async () => {
  chooseSeed()
  await writeFile(join(repo, 'catalog.yaml'), 'seeds: [{id: x, name: X, path: ../otro}]')
  await expect(init(root)).rejects.toThrow('Ruta')
  chooseSeed()
  await rm(repo, { recursive: true })
  await expect(init(root)).rejects.toThrow('catalog.yaml')
  expect(await readdir(root)).toEqual([])
})

test('Seed preserva las instrucciones existentes si la semilla trae el mismo archivo', async () => {
  await writeFile(join(repo, 'nueva/AGENTS.md'), 'regla semilla')
  await writeFile(join(root, 'AGENTS.md'), 'regla del equipo')
  chooseSeed().mockResolvedValueOnce('nueva')
  await expect(init(root)).rejects.toThrow('Colisión')
  expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toBe('regla del equipo')
  expect(await readdir(root)).toEqual(['AGENTS.md'])
})

test.each(['stable', 'v1', 'a'.repeat(40)])('conserva la procedencia histórica %s y el framework al actualizar', async ref => {
  chooseSeed().mockResolvedValueOnce('nueva')
  await init(root)
  const configPath = join(root, '.nexo/config.yaml')
  const config = parse(await readFile(configPath, 'utf8'))
  const legacy = { id: 'retirada', repository: pathToFileURL(repo).href, ref, commit: 'a'.repeat(40) }
  await writeFile(configPath, JSON.stringify({ ...config, seed: legacy }))
  await writeFile(join(root, 'nuevo.txt'), 'edición del equipo')
  expect(await init(root)).toContain('Ya inicializaste')
  expect(await update(root)).toContain('al día')
  expect(parse(await readFile(configPath, 'utf8')).seed).toEqual(legacy)
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('edición del equipo')
})

test('crea otro destino con Git propio y procedencia, o cancela antes de crearlo', async () => {
  const target = join(temp, 'qa-equipo')
  for (const apply of [false, true]) {
    chooseSeed().mockResolvedValueOnce('playwright').mockResolvedValueOnce('new').mockResolvedValueOnce('git')
    vi.mocked(prompts.text).mockResolvedValueOnce('qa-equipo').mockResolvedValueOnce('..')
    vi.mocked(prompts.confirm).mockResolvedValueOnce(apply)
    if (!apply) {
      await expect(init(root)).rejects.toThrow('cancelada')
      expect(await readdir(temp)).not.toContain('qa-equipo')
    } else {
      const message = await init(root)
      expect(message).toContain(target)
      expect(message).toContain('pedile «auditá QA-123».')
      for (const name of ['package.json', 'package-lock.json']) {
        const data = JSON.parse(await readFile(join(target, name), 'utf8'))
        expect(data.name).toBe('qa-equipo')
        if (name === 'package-lock.json') expect(data.packages[''].name).toBe('qa-equipo')
      }
      expect(parse(await readFile(join(target, '.nexo/config.yaml'), 'utf8')).seed.nexoVersion).toBe(version)
      expect(git('-C', target, 'remote')).toBe('')
      expect(git('-C', target, 'branch', '--list')).toBe('')
    }
    expect(await readdir(root)).toEqual([])
  }
})

test('rechaza nombres, destinos ocupados y repositorios anidados', async () => {
  for (const [name, parent] of [['../qa', '..'], ['project', '..'], ['qa', repo]]) {
    chooseSeed().mockResolvedValueOnce('nueva').mockResolvedValueOnce('new')
    vi.mocked(prompts.text).mockResolvedValueOnce(name)
    if (name !== '../qa') vi.mocked(prompts.text).mockResolvedValueOnce(parent)
    await expect(init(root)).rejects.toThrow()
    expect(await readdir(root)).toEqual([])
  }
})

test('la carpeta actual conserva su historial, rama y remoto', async () => {
  git('-C', root, 'init', '-q', '-b', 'equipo')
  git('-C', root, 'commit', '--allow-empty', '-qm', 'inicio')
  git('-C', root, 'remote', 'add', 'origin', 'example.invalid')
  const head = git('-C', root, 'rev-parse', 'HEAD')
  chooseSeed().mockResolvedValueOnce('nueva')
  await init(root)
  expect(git('-C', root, 'rev-parse', 'HEAD')).toBe(head)
  expect(git('-C', root, 'branch', '--show-current')).toBe('equipo')
  expect(git('-C', root, 'remote', 'get-url', 'origin')).toBe('example.invalid')
})

test('protege el directorio interno de Git al usar la carpeta actual', async () => {
  git('-C', root, 'init', '-q')
  const metadata = join(root, '.git')
  const before = await readdir(metadata)
  chooseSeed().mockResolvedValueOnce('nueva')
  await expect(init(metadata)).rejects.toThrow('archivos internos de Git')
  expect(await readdir(metadata)).toEqual(before)
})
