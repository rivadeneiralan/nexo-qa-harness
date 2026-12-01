import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { discoverRepos } from '../src/repos'
import { refreshPlan, refreshRepo } from '../src/refresh-repo'
import { compareChanges } from '../src/audit'
test('actualiza solo el clon confirmado y conserva ramas divergentes y archivos locales', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-ff-'))
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  try {
    git(root, 'init', '-qb', 'qa', 'upstream')
    const upstream = join(root, 'upstream')
    git(upstream, 'commit', '--allow-empty', '-qm', 'base')
    const base = git(upstream, 'rev-parse', 'HEAD')
    git(root, 'clone', '-q', 'upstream', 'local')
    const [repo] = await discoverRepos(join(root, 'local'))
    await writeFile(join(upstream, 'contract.txt'), 'nuevo')
    git(upstream, 'add', '.'); git(upstream, 'commit', '-qm', 'QA-123 cambia contrato')
    const plan = await refreshPlan(repo)
    await expect(refreshRepo(repo, 'otro')).rejects.toThrow('confirmar')
    const result = await refreshRepo(repo, plan.confirmation)
    expect(result.head).toBe(git(upstream, 'rev-parse', 'HEAD'))
    expect(compareChanges(repo, base.slice(0, 9), result.head).files).toEqual(['contract.txt'])
    await writeFile(join(repo.path, 'contract.txt'), 'trabajo')
    await expect(refreshPlan(repo)).rejects.toThrow('locales')
    expect(await readFile(join(repo.path, 'contract.txt'), 'utf8')).toBe('trabajo')
    git(repo.path, 'commit', '-qam', 'local')
    git(upstream, 'commit', '--allow-empty', '-qm', 'otro')
    const local = git(repo.path, 'rev-parse', 'HEAD')
    await expect(refreshRepo(repo, (await refreshPlan(repo)).confirmation)).rejects.toThrow('fast-forward')
    expect(git(repo.path, 'rev-parse', 'HEAD')).toBe(local)
    git(repo.path, 'branch', '--unset-upstream')
    await expect(refreshPlan(repo)).rejects.toThrow('upstream')
  } finally { await rm(root, { recursive: true, force: true }) }
}, 20000)
