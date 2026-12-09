vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import * as prompts from '@clack/prompts'
import { init } from '../src/init'
vi.mock('@clack/prompts', { spy: true })
import { configureInventory, inventoryReport, loadInventory } from '../src/repo-inventory'
import { discoverRepos, readRepos } from '../src/repos'
import { writePrivate } from '../src/private'

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, stdio: 'pipe' })
test('resume 53 clones y detecta la excepción sin asignar orden', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-53-'))
  try {
    const roots = [join(temp, 'front'), join(temp, 'back')]
    for (const root of roots) await mkdir(root)
    const template = join(temp, 'modelo')
    git(temp, 'init', '-q', template)
    git(template, 'commit', '--allow-empty', '-qm', 'base')
    git(template, 'remote', 'add', 'equipo', 'https://git.example/equipo/componente.git')
    git(template, 'update-ref', 'refs/remotes/equipo/inicial', 'HEAD')
    for (let i = 0; i < 53; i++) await cp(template, join(roots[i % 2], 'repo-' + i), { recursive: true })
    git(join(roots[0], 'repo-0'), 'update-ref', '-d', 'refs/remotes/equipo/inicial')
    await mkdir(join(roots[0], '.git'))
    const qa = join(temp, 'qa')
    await mkdir(qa)
    vi.mocked(prompts.select).mockResolvedValueOnce('libre').mockResolvedValueOnce('current')
    vi.mocked(prompts.multiselect).mockResolvedValueOnce(['codex']).mockResolvedValueOnce([])
    for (const path of [...roots, '']) vi.mocked(prompts.text).mockResolvedValueOnce(path)
    vi.mocked(prompts.confirm).mockResolvedValueOnce(true)
    await init(qa)
    expect(vi.mocked(prompts.multiselect)).toHaveBeenCalledTimes(2)
    const data = inventoryReport((await loadInventory(qa))!)
    expect(data.known).toBe(53)
    expect(data.conventions[0]).toMatchObject({ count: 52, exceptions: [data.clones.find(c => c.path.endsWith('repo-0'))!.id] })
    expect(data.warnings.join(' ')).toContain('está vacío')
    expect(data.order).toEqual([])
    expect(await loadInventory(temp)).toBeUndefined()
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 120000)

test('mantiene identidad al migrar y mover un clon, valida antes de aplicar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-migrar-'))
  try {
    const products = join(root, 'producto'), api = join(products, 'api')
    await mkdir(products)
    git(root, 'init', '-q', api); git(api, 'commit', '--allow-empty', '-qm', 'base')
    git(api, 'remote', 'add', 'origen', 'https://git.example/equipo/api.git')
    git(api, 'update-ref', 'refs/remotes/origen/uno', 'HEAD')
    const [repo] = await discoverRepos(products)
    await writePrivate(root, 'repos', [{ ...repo, branches: ['anterior'] }])
    const args = ['configure', '--stdin']
    const proposal = { roots: [products] }
    const plan = JSON.parse(await configureInventory(root, args, proposal))
    await expect(configureInventory(root, [...args, '--apply', 'incorrecto'], proposal)).rejects.toThrow()
    expect(await loadInventory(root)).toBeUndefined()
    await configureInventory(root, [...args, '--apply', plan.confirmation], proposal)
    expect((await readRepos(root))[0].branches).toEqual(['anterior'])
    await rename(api, join(products, 'nuevo'))
    const update = { ...proposal, order: ['refs/remotes/origen/uno'], exclude: [repo.id] }
    const moved = JSON.parse(await configureInventory(root, args, update))
    expect(moved.clones.map((c: { id: string }) => c.id)).toEqual([repo.id])
    await configureInventory(root, [...args, '--apply', moved.confirmation], update)
    expect(await readRepos(root)).toEqual([])
    const before = await readFile(join(root, '.nexo/local/inventory.json'))
    await expect(configureInventory(root, args, { order: ['refs/remotes/origen/falta'] })).rejects.toThrow()
    expect(await readFile(join(root, '.nexo/local/inventory.json'))).toEqual(before)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 30000)
