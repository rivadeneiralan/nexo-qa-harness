import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, vi } from 'vitest'
import * as prompts from '@clack/prompts'
import { branchRef, chooseRepos, discoverRepos, readRepos, repoReport } from '../src/repos'
import { writePrivate } from '../src/private'
vi.mock('@clack/prompts', { spy: true })
test('selecciona clones, deduplica rutas y conserva la rama y los archivos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-repos-'))
  const products = join(root, 'producto')
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim()
  try {
    await mkdir(products)
    for (const name of ['api', 'web', 'omitido']) {
      const path = join(products, name)
      await mkdir(path)
      git(path, 'init', '-qb', 'equipo/uno')
      git(path, 'commit', '--allow-empty', '-qm', 'base')
      git(path, 'branch', 'otra')
    }
    git(root, 'init', '-q')
    const found = await discoverRepos(products)
    expect(found).toHaveLength(3)
    expect((await discoverRepos(root)).map(repo => repo.path).sort()).toEqual([root, ...found.map(repo => repo.path)].sort())
    const ids = found.slice(0, 2).map(r => r.id)
    for (const v of [join(root, 'inexistente'), products, found[0].path, '', 'equipo/uno', '', 'otra', 'ausente'])
      vi.mocked(prompts.text).mockResolvedValueOnce(v)
    vi.mocked(prompts.multiselect).mockResolvedValueOnce(ids).mockResolvedValueOnce([ids[1]])
    const chosen = await chooseRepos(root)
    await writePrivate(root, 'repos', chosen)
    expect(await readRepos(root)).toEqual(chosen)
    expect(chosen.map(r => r.branches)).toEqual([['equipo/uno'], ['otra', 'ausente']])
    expect(JSON.stringify(await repoReport(chosen))).toContain('Rama ausente')
    expect(git(root, 'check-ignore', '.nexo/local/repos.json')).toBe('.nexo/local/repos.json')
    const repo = chosen[0]
    git(repo.path, 'update-ref', 'refs/remotes/origin/otra', 'HEAD')
    git(repo.path, 'commit', '--allow-empty', '-qm', 'siguiente')
    git(repo.path, 'branch', '-f', 'otra', 'HEAD')
    expect(() => branchRef(repo, 'otra')).toThrow('ambigua')
    await writeFile(join(repo.path, 'propio.txt'), 'sin registrar')
    const before = git(repo.path, 'status', '--porcelain', '--branch')
    vi.mocked(prompts.text).mockResolvedValueOnce(prompts.CANCEL_SYMBOL)
    await expect(chooseRepos(root, chosen)).rejects.toThrow('cancelada')
    expect(await readRepos(root)).toEqual(chosen)
    expect(git(repo.path, 'status', '--porcelain', '--branch')).toBe(before)
    await expect(discoverRepos(join(root, 'ausente'))).rejects.toThrow('carpeta')
  } finally { vi.restoreAllMocks(); await rm(root, { recursive: true, force: true }) }
})
