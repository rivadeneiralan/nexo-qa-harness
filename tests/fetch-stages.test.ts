vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, vi } from 'vitest'
import { configureInventory, loadInventory } from '../src/repo-inventory'
import { fetchCommand, freshness } from '../src/fetch-refs'
import { mapCommand } from '../src/component-map'
import { auditCommand } from '../src/audit'
import { advance } from '../src/audit-stage'
import { validation } from '../src/validation'
import { recordWork, saveSnapshot, workContext } from '../src/work'

test('dos commits exactos, consumidor sin cambios y validación independiente por etapa, incluso en un clon sucio', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-etapas-'))
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  try {
    const products = join(temp, 'clones'), root = join(temp, 'qa')
    await mkdir(products); await mkdir(join(root, '.nexo'), { recursive: true })
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex]')
    const ref1 = 'refs/remotes/origin/preliminar', ref2 = 'refs/remotes/origin/equipo/qa'
    for (const name of ['api', 'bff', 'web', 'otro']) {
      git(temp, 'init', '-qb', 'preliminar', name)
      const remote = join(temp, name)
      await writeFile(join(remote, '.gitignore'), 'privado.txt\n')
      git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'inicio')
      git(remote, 'branch', 'equipo/qa')
      git(products, 'clone', '-q', remote, name)
      if (name !== 'web') git(remote, 'commit', '--allow-empty', '-qm', name === 'otro' ? 'QA-120' : 'QA-12')
      git(remote, 'branch', '-f', 'equipo/qa', 'HEAD')
    }
    const api = join(products, 'api')
    git(api, 'commit', '--allow-empty', '-qm', 'exclusivo local')
    await writeFile(join(api, 'equipo.txt'), 'index'); git(api, 'add', 'equipo.txt')
    await writeFile(join(api, 'equipo.txt'), 'trabajando'); await writeFile(join(api, 'privado.txt'), 'privado')
    const state = async () => [git(api, 'symbolic-ref', 'HEAD'), git(api, 'rev-parse', 'HEAD'), git(api, 'status', '--porcelain'),
    (await readFile(join(api, '.git/index'))).toString('base64'), await readFile(join(api, 'privado.txt'), 'utf8'), await readFile(join(api, 'equipo.txt'), 'utf8')]
    const before = await state()
    const configure = { roots: [products], order: [ref1, ref2] }
    const plan = JSON.parse(await configureInventory(root, ['configure', '--stdin'], configure))
    await configureInventory(root, ['configure', '--stdin', '--apply', plan.confirmation], configure)
    const clones = (await loadInventory(root))!.clones
    const bindings = Object.fromEntries(clones.map(c => [c.path.split(/[\\/]/).pop()!, c.id]))
    const map = {
      components: Object.keys(bindings).map(id => ({ id, role: id === 'web' ? 'frontend' : 'backend', sources: ['contrato.json'] })),
      relations: [{ from: 'web', to: 'api', source: 'contrato.json' }], bindings
    }
    const mp = JSON.parse(await mapCommand(root, ['--stdin'], map)); await mapCommand(root, ['--stdin', '--apply', mp.confirmation], map)
    const fetch = async (args: string[]) => { const p = JSON.parse(await fetchCommand(root, args)); return JSON.parse(await fetchCommand(root, [...args, '--apply', p.confirmation])).results }
    expect((await fetch(['--all'])).every((r: { sha: string }) => r.sha)).toBe(true)
    expect(await state()).toEqual(before)
    const current = clones.find(c => c.id === bindings.api)!
    expect((await freshness(root, current, ref2)).status).toBe('caché local')
    const story = await saveSnapshot(root, ['jira', 'fixture', 'QA-12'], { origin: 'jira', id: 'QA-12', description: 'https://git.example/faltante/backend/pull/1' }, {})
    const audit = JSON.parse(await auditCommand([story.key], root))
    expect(audit.scope.map((r: { component: string }) => r.component).sort()).toEqual(['api', 'bff', 'web'])
    expect(audit.scope.find((r: { component: string }) => r.component === 'web').association).toBe('dependencia confirmada')
    expect(audit.pendingRepositories[0].repository).toBe('git.example/faltante/backend')
    expect(audit.scope.every((r: { ref: string }) => r.ref === ref1)).toBe(true)
    expect(JSON.parse(await auditCommand([story.key, bindings.api, 'auto', git(api, 'rev-parse', ref1)], root)).changes[0].baseRef).toBe(ref1)
    await expect(auditCommand([story.key, bindings.api, ref2, ref1], root)).rejects.toThrow('avance')
    const { revision } = await workContext(root, story.key)
    await validation(root, story.key, 'plan', { id: 'C1', revision, criterion: 'Precio', expected: '12' })
    await validation(root, story.key, 'observe', { id: 'C1', revision, environment: 'qa', status: 'PASS', source: 'execution', authorizedTestEnvironment: true, tool: 'fixture', observed: '12', evidence: 'fixture' })
    await recordWork(root, story.key, { revision, id: 'functional-rules-review', kind: 'aprendizaje', state: 'aprobada',
      confirmed: true, functional_rules_reviewed: true, detail: 'Sin cambios confirmados por QA', source: 'QA', next: 'Avanzar de etapa' })
    const targets = audit.scope.map((r: { repo: string; path: string }) => ({ repo: r.repo, change: git(r.path, 'rev-parse', ref1), deployed: git(r.path, 'rev-parse', ref1) }))
    const proposed = { deployment: 'deploy-local-2', targets }
    await expect(advance(root, story.key, revision, [], proposed)).rejects.toThrow('fetch')
    await fetch(['--all', '--next'])
    const second = JSON.parse(await advance(root, story.key, revision, [], proposed))
    expect(await workContext(root, story.key)).toMatchObject({ stage: 1, functional_rules_reviewed: true })
    await expect(advance(root, story.key, revision, ['--apply', 'anterior'], proposed)).rejects.toThrow()
    await advance(root, story.key, revision, ['--apply', second.confirmation], proposed)
    expect(await workContext(root, story.key)).toMatchObject({ stage: 2, functional_rules_reviewed: false, caseStates: [{ id: 'C1', state: 'pendiente' }] })
    expect((await validation(root, story.key)).history![0].attempts[0].status).toBe('PASS')
    expect(JSON.parse(await auditCommand([story.key], root)).scope.every((r: { ref: string }) => r.ref === ref2)).toBe(true)
    await rename(join(temp, 'otro'), join(temp, 'offline'))
    const partial = await fetch(['--all'])
    expect(partial.filter((r: { error?: string }) => r.error)).toHaveLength(1)
    expect(partial.filter((r: { sha?: string }) => r.sha)).toHaveLength(3)
    expect(await state()).toEqual(before)
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 90000)
