import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import * as prompts from '@clack/prompts'
import { saveSource } from '../src/config'
import { init } from '../src/init'
import { discover } from '../src/discovery'

vi.mock('@clack/prompts', { spy: true })
let temp: string, repo: string, root: string
function git(...args: string[]) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=Nexo', '-c', 'user.email=test@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim()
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
  vi.mocked(prompts.multiselect).mockResolvedValue(['codex'])
  vi.mocked(prompts.confirm).mockResolvedValue(true)
})

afterEach(async () => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  await rm(temp, { recursive: true, force: true })
})

test.each(['pytest', 'playwright', 'nueva'])('Seed copia solo %s y registra el commit', async id => {
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockImplementationOnce(async options => {
    expect(options.options.map(o => o.value)).toContain(id)
    return id
  })
  await init(root)
  const config = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
  expect(config.seed).toMatchObject({ id, commit: git('rev-parse', 'HEAD') })
  expect(config.discovery).toEqual(await discover(root, new Map()))
  const expected = await readdir(join(repo, id))
  expect((await readdir(root)).sort()).toEqual([...expected, '.nexo', '.agents', 'AGENTS.md'].sort())
})

test('colisión y cancelación conservan el destino', async () => {
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('nueva')
  vi.mocked(prompts.confirm).mockResolvedValueOnce(false)
  await expect(init(root)).rejects.toThrow('cancelada')
  expect(await readdir(root)).toEqual([])
  await writeFile(join(root, 'nuevo.txt'), 'original')
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('nueva')
  await expect(init(root)).rejects.toThrow('Colisión')
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('original')
  expect(await readdir(root)).toEqual(['nuevo.txt'])
})

test('catálogo inválido y fuente inaccesible conservan el destino', async () => {
  vi.mocked(prompts.select).mockResolvedValue('seed')
  await writeFile(join(repo, 'catalog.yaml'), 'seeds: [{id: x, name: X, path: ../otro}]')
  git('commit', '-qam', 'catálogo inválido')
  await expect(init(root)).rejects.toThrow('Ruta')
  await rm(repo, { recursive: true })
  await expect(init(root)).rejects.toThrow('Git')
  expect(await readdir(root)).toEqual([])
})

test('Seed preserva las instrucciones existentes si la semilla trae el mismo archivo', async () => {
  await writeFile(join(repo, 'nueva/AGENTS.md'), 'regla semilla')
  git('add', '.')
  git('commit', '-qm', 'instrucciones de semilla')
  await writeFile(join(root, 'AGENTS.md'), 'regla del equipo')
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('nueva')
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
  vi.mocked(prompts.select).mockResolvedValueOnce('seed').mockResolvedValueOnce('nueva')
  await init(root)
  expect(await readFile(join(root, 'nuevo.txt'), 'utf8')).toBe('contenido')
  expect(parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8')).seed).toMatchObject({ ref, commit })
})
