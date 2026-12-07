vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import * as prompts from '@clack/prompts'
import { readSource, saveSource } from '../src/config'
import { init } from '../src/init'
import { discover } from '../src/discovery'

vi.mock('@clack/prompts', { spy: true })
let temp: string, repo: string, root: string
function git(...args: string[]) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=Nexo', '-c', 'user.email=test@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim()
}

function useDefaultCatalog() {
  return vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('default')
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'nexo-test-'))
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
  git('add', '.')
  git('commit', '-qm', 'fixture')
  await saveSource({ repository: pathToFileURL(repo).href })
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
  git('commit', '-qam', 'metadatos inválidos')
  const select = useDefaultCatalog()
  await expect(init(root)).rejects.toThrow(String(field) + ' de invalida')
  expect(select).toHaveBeenCalledTimes(2)
  expect(await readdir(root)).toEqual([])
})

test('cancelar el cambio de catálogo conserva el proyecto y el predeterminado', async () => {
  const original = await readSource()
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce(prompts.CANCEL_SYMBOL)
  await expect(init(root)).rejects.toThrow('cancelada')
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('project')
  vi.mocked(prompts.text).mockResolvedValueOnce('https://example.org/otro').mockResolvedValueOnce(prompts.CANCEL_SYMBOL)
  await expect(init(root)).rejects.toThrow('cancelada')
  expect(await readSource()).toEqual(original)
  expect(await readdir(root)).toEqual([])
})

test.each(['pytest', 'playwright', 'mobile', 'nueva'])('Seed copia solo %s y registra el commit', async id => {
  useDefaultCatalog().mockImplementationOnce(async options => {
    expect(options.options.map(o => o.value)).toContain(id)
    const option = options.options.find(o => o.value === id)
    if (id === 'nueva') expect(option?.hint).toBeFalsy()
    if (id === 'pytest') expect(option?.hint).toContain('Python, Pytest, Requests · Validá APIs')
    return id
  })
  await init(root)
  const config = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
  expect(config.seed).toMatchObject({ id, commit: git('rev-parse', 'HEAD') })
  if (id === 'nueva') {
    expect(config.seed).not.toHaveProperty('technologies')
    expect(config.seed).not.toHaveProperty('description')
  }
  expect(config.discovery).toEqual(await discover(root, new Map()))
  const expected = await readdir(join(repo, id))
  expect((await readdir(root)).sort()).toEqual([...expected, '.engram', '.nexo', '.agents', '.codex', 'AGENTS.md'].sort())
})

test('colisión y cancelación conservan el destino', async () => {
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  vi.mocked(prompts.confirm).mockResolvedValueOnce(false)
  await expect(init(root)).rejects.toThrow('cancelada')
  expect(await readdir(root)).toEqual([])
  await writeFile(join(root, 'nuevo.txt'), 'original')
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  await expect(init(root)).rejects.toThrow('Colisión')
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('original')
  expect(await readdir(root)).toEqual(['nuevo.txt'])
})

test('catálogo inválido y fuente inaccesible conservan el destino', async () => {
  useDefaultCatalog()
  await writeFile(join(repo, 'catalog.yaml'), 'seeds: [{id: x, name: X, path: ../otro}]')
  git('commit', '-qam', 'catálogo inválido')
  await expect(init(root)).rejects.toThrow('Ruta')
  useDefaultCatalog()
  await rm(repo, { recursive: true })
  await expect(init(root)).rejects.toThrow('Git')
  expect(await readdir(root)).toEqual([])
})

test('Seed preserva las instrucciones existentes si la semilla trae el mismo archivo', async () => {
  await writeFile(join(repo, 'nueva/AGENTS.md'), 'regla semilla')
  git('add', '.')
  git('commit', '-qm', 'instrucciones de semilla')
  await writeFile(join(root, 'AGENTS.md'), 'regla del equipo')
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  await expect(init(root)).rejects.toThrow('Colisión')
  expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toBe('regla del equipo')
  expect(await readdir(root)).toEqual(['AGENTS.md'])
})

test.each(['rama', 'tag', 'commit'])('Seed materializa el contenido de la referencia %s', async tipo => {
  const commit = git('rev-parse', 'HEAD')
  git('branch', 'base', commit)
  git('tag', 'v1', commit)
  await writeFile(join(repo, 'nueva/nuevo.txt'), 'contenido posterior')
  git('commit', '-qam', 'siguiente')
  const ref = tipo === 'rama' ? 'base' : tipo === 'tag' ? 'v1' : commit
  await saveSource({ repository: pathToFileURL(repo).href, ref })
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  await init(root)
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('contenido')
  expect(parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8')).seed).toMatchObject({ ref, commit })
})

test('crea otro destino con Git propio y procedencia, o cancela antes de crearlo', async () => {
  const target = join(temp, 'qa-equipo')
  for (const apply of [false, true]) {
    useDefaultCatalog().mockResolvedValueOnce('playwright').mockResolvedValueOnce('new').mockResolvedValueOnce('git')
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
      expect(parse(await readFile(join(target, '.nexo/config.yaml'), 'utf8')).seed.commit).toBe(git('rev-parse', 'HEAD'))
      expect(git('-C', target, 'remote')).toBe('')
      expect(git('-C', target, 'branch', '--list')).toBe('')
    }
    expect(await readdir(root)).toEqual([])
  }
})

test('rechaza nombres, destinos ocupados y repositorios anidados', async () => {
  for (const [name, parent] of [['../qa', '..'], ['project', '..'], ['qa', repo]]) {
    useDefaultCatalog().mockResolvedValueOnce('nueva').mockResolvedValueOnce('new')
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
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  await init(root)
  expect(git('-C', root, 'rev-parse', 'HEAD')).toBe(head)
  expect(git('-C', root, 'branch', '--show-current')).toBe('equipo')
  expect(git('-C', root, 'remote', 'get-url', 'origin')).toBe('example.invalid')
})

test('protege el directorio interno de Git al usar la carpeta actual', async () => {
  git('-C', root, 'init', '-q')
  const metadata = join(root, '.git')
  const before = await readdir(metadata)
  useDefaultCatalog().mockResolvedValueOnce('nueva')
  await expect(init(metadata)).rejects.toThrow('archivos internos de Git')
  expect(await readdir(metadata)).toEqual(before)
})
