import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { discoverRepos } from '../src/git-repo'
import { listRemotes } from '../src/repo-inventory'
import { directSubtasks, remoteStory } from '../src/stories'

const site = 'https://qa.example.invalid'
const parent = 'QA-100'
const apiKey = 'QA-101', webKey = 'QA-102'
function jira(key: string, fields: Record<string, unknown>) {
  return { key, self: site + '/browse/' + key, fields }
}
function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

test('normaliza solo claves Jira directas y distingue lista vacía de relación desconocida', () => {
  function scope(subtasks?: unknown) {
    const story = remoteStory('jira', jira(parent, { subtasks, parent: { key: 'QA-99' }, issuelinks: [{ outwardIssue: { key: 'QA-500' } }] }))
    return directSubtasks(story)
  }
  expect(scope([])).toEqual({ keys: new Set(), complete: true })
  expect(scope()).toEqual({ keys: new Set(), complete: false })
  expect(scope([{ key: apiKey }, { key: apiKey }, {}, { key: parent }, { key: 'QA-0' }, { key: '42' }, { key: 'QA-101.*' }]))
    .toEqual({ keys: new Set([apiKey]), complete: false })
  expect(scope([{ key: webKey, fields: { subtasks: [{ key: 'QA-200' }] } }])).toEqual({ keys: new Set([webKey]), complete: true })
})

test('el CLI audita las dos subtareas bajo los criterios del padre y refresca solo el alcance técnico', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'nexo-subtareas-')))
  const qa = join(root, 'qa'), products = join(root, 'producto')
  const trace = join(root, 'git-trace.jsonl')
  const run = (args: string[], input?: unknown, tracing = false) => execFileSync(process.execPath,
    ['--require', resolve('tests/fixtures/engram.cjs'), resolve('dist/cli.js'), ...args], {
      cwd: qa, encoding: 'utf8', input: input === undefined ? '' : JSON.stringify(input), stdio: ['pipe', 'pipe', 'pipe'],
      env: tracing ? { ...process.env, GIT_TRACE2_EVENT: trace } : process.env
    })
  const json = (args: string[], input?: unknown) => JSON.parse(run(args, input))
  const start = (children?: string[], criteria = 'Mostrar el total confirmado.') => json(['work', 'start', parent], jira(parent, {
    summary: 'Consultar total', 'Acceptance Criteria': criteria,
    subtasks: children?.map(key => ({ key, fields: {} }))
  }))
  const audit = ['audit', parent]
  try {
    await mkdir(join(qa, '.nexo/local'), { recursive: true })
    await writeFile(join(qa, '.nexo/config.yaml'), JSON.stringify({ mode: 'adopt', assistants: ['codex'], integrations: { jira: { instance: site, method: 'mcp' } } }))
    // El piloto usa el transporte local de Engram y un snapshot recibido por stdin.
    run(['memory', 'enable'])
    await writeFile(join(qa, '.nexo/activities.yaml'), await readFile(resolve('resources/activities.yaml')))
    const names = ['api', 'web', 'consumidor', 'otro', 'excluido']
    const api = join(products, 'api'), web = join(products, 'web'), other = join(products, 'otro')
    const ref = 'refs/remotes/origin/qa'
    for (const name of names) {
      const path = join(products, name)
      await mkdir(path, { recursive: true })
      git(path, 'init', '-qb', 'qa')
      git(path, 'commit', '--allow-empty', '-qm', 'base')
      git(path, 'branch', 'stage2')
      git(path, 'remote', 'add', 'origin', path)
      git(path, 'update-ref', ref, 'HEAD')
    }
    git(api, 'branch', 'feature/' + apiKey)
    git(web, 'branch', 'feature/' + webKey)
    git(other, 'branch', 'feature/QA-1010')
    git(other, 'commit', '--allow-empty', '-qm', 'QA-1010 OTRO_QA-101 QA-102A')
    git(join(products, 'excluido'), 'branch', 'feature/' + apiKey)
    const clones = (await discoverRepos(products)).map(repo => ({ ...repo, localOrder: [ref, 'refs/remotes/origin/stage2'], refs: [ref],
      remotes: listRemotes(repo), technologies: [], excluded: basename(repo.path) === 'excluido' }))
    await writeFile(join(qa, '.nexo/local/inventory.json'), JSON.stringify({ clones, roots: [products], warnings: [], order: [], exceptions: {} }))
    const { key } = start([apiKey, webKey, apiKey])
    const story = json(['work', 'story', parent])
    const criterion = story.criterionIds[0]
    expect(story.metadata.subtasks).toContain(webKey)
    expect(story.criteria).toEqual(['Mostrar el total confirmado.'])
    const output = run(audit, undefined, true)
    const { scope, revision, coverage } = JSON.parse(output)
    expect(scope).toHaveLength(2)
    expect(coverage).toMatchObject({ searched: 4, excluded: 1 })
    expect(coverage.subtasks).toBeUndefined()
    for (const [path, ticket] of [[api, apiKey], [web, webKey]]) {
      expect(scope.find((row: {path: string}) => row.path === path)).toMatchObject({
        association: 'directa', matchedKeys: [ticket], candidates: ['feature/' + ticket], commits: [], integrated: []
      })
    }
    const calls = (await readFile(trace, 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line))
      .filter(row => row.event === 'start').map(row => row.argv as string[])
    for (const repo of clones) {
      const commands = calls.filter(argv => argv.includes(repo.path))
      for (const name of ['log', 'for-each-ref'])
        expect(commands.filter(argv => argv.includes(name))).toHaveLength(repo.excluded ? 0 : 1)
    }
    const dir = join(qa, '.nexo/stories', key)
    const ids = Object.fromEntries(clones.map(clone => [basename(clone.path), clone.id]))
    const delegate = ['delegate', 'functional-audit', parent, '--repo']
    const relation = { from: 'consumidor', to: 'api', source: 'contrato.ts' }
    const map = { components: ['consumidor', 'api', 'web'].map(id => ({ id, role: 'servicio', sources: ['contrato.ts'] })), relations: [relation] }
    const local = join(qa, '.nexo/local')
    const saveMap = (relations: typeof map.relations) => writeFile(join(local, 'components.json'), JSON.stringify({ ...map, relations }))
    await writeFile(join(local, 'component-bindings.json'), JSON.stringify(ids))
    await writeFile(join(products, 'consumidor/contrato.ts'), 'export const total = "/api/total"')
    git(join(products, 'consumidor'), 'add', 'contrato.ts')
    git(join(products, 'consumidor'), 'commit', '-qm', 'Consumir el contrato del total')
    git(join(products, 'consumidor'), 'update-ref', ref, 'HEAD')
    await saveMap([relation])
    async function historyFiles() {
      const stories = join(qa, '.nexo/stories')
      const entries = await readdir(stories, { recursive: true, withFileTypes: true })
      return Promise.all(entries.filter(e => e.isFile()).map(async e => {
        const path = join(e.parentPath, e.name)
        return [path, await readFile(path, 'utf8')]
      }))
    }
    json(['validate', parent, 'plan'], [{ revision, id: 'C-1', criterion, expected: 'Total confirmado' }])
    json(['validate', parent, 'observe'], [{ revision, id: 'C-1', status: 'PASS', environment: 'qa', tool: 'runner', source: 'execution',
      authorizedTestEnvironment: true, observed: 'Total visible', evidence: 'captura-local' }])
    json([...audit, 'finding'], { revision, id: 'F-1', kind: 'criterio', criterion, conclusion: 'Cumple', detail: 'Contrato revisado', source: 'fixture' })
    const validations = await readFile(join(dir, 'validaciones.json'))
    const findings = await readFile(join(dir, 'hallazgos.json'))
    for (const [path, ticket] of [[api, apiKey], [web, webKey]]) {
      git(path, 'branch', '-d', 'feature/' + ticket)
      git(path, 'commit', '--allow-empty', '-qm', 'Cambio de contrato', '-m', ticket)
    }
    git(api, 'commit', '--allow-empty', '-qm', 'Coordinación ' + apiKey + '/' + webKey, '-m', 'detalle privado '.repeat(200))
    const head = git(api, 'rev-parse', 'HEAD')
    const result = run(audit)
    const commits = JSON.parse(result).scope
    expect(commits).toHaveLength(3)
    const backend = commits.find((r: { path: string }) => r.path === api)
    expect(backend.candidates).toEqual([])
    expect(backend.commits).toEqual([head, git(api, 'rev-parse', 'HEAD~1')])
    expect(backend.commitKeys).toEqual([[apiKey, webKey], [apiKey]])
    expect(backend.integrated).toEqual([])
    expect(result).not.toContain('detalle privado')
    expect(Buffer.byteLength(result)).toBeLessThan(10000)
    expect(commits.find((r: { path: string }) => r.path === web).matchedKeys).toEqual([webKey])
    const before = await historyFiles()
    await writeFile(trace, '')
    const args = [...delegate, ids.api, ids.api, ids.web, ids.consumidor, ids.otro]
    const batch = JSON.parse(run(args, undefined, true))
    expect(batch.shared).toMatchObject({ storyId: parent, key, revision, criteria: story.criteria, criterionIds: [criterion] })
    expect(batch.packets.map((p: {repo: {id: string}}) => p.repo.id)).toEqual([ids.api, ids.web, ids.consumidor])
    expect(batch.packets[0].repo).toMatchObject({ matchedKeys: backend.matchedKeys, commitKeys: backend.commitKeys,
      commits: backend.commits, sha: git(api, 'rev-parse', ref), changes: [], ref })
    expect(batch.packets[1].repo).toMatchObject({ matchedKeys: [webKey], sha: git(web, 'rev-parse', ref) })
    expect(batch.packets[2].repo).toMatchObject({ relations: [relation], commits: [], reason: 'relacionado con api' })
    expect(batch.blocked).toEqual([{ repo: ids.otro, reason: expect.stringContaining('fuera del alcance') }])
    expect(await historyFiles()).toEqual(before)
    const commands = (await readFile(trace, 'utf8')).trim().split(/\r?\n/).map(l => JSON.parse(l))
      .filter(r => r.event === 'start').map(r => r.argv as string[])
    for (const clone of clones) {
      const localCommands = commands.filter(argv => argv.includes(clone.path))
      for (const operation of ['log', '--format=%(refname:short)'])
        expect(localCommands.filter(argv => argv.includes(operation))).toHaveLength(clone.excluded ? 0 : 1)
    }
    expect(commands.some(argv => argv.includes('pull') || argv.includes('fetch'))).toBe(false)
    const simple = run([...delegate, ids.api])
    expect(JSON.parse(simple)).toMatchObject({ ...batch.shared, ...batch.packets[0] })
    expect(simple).not.toContain(ids.otro)
    const configFile = join(qa, '.nexo/config.yaml')
    const config = parse(await readFile(configFile, 'utf8'))
    await writeFile(configFile, JSON.stringify({ ...config, delegation: 'off' }))
    expect(json(args)).toEqual(batch)
    expect(json(audit).scope).toEqual(commits)
    await writeFile(configFile, JSON.stringify(config))

    const fetch = ['repos', 'fetch', ids.api]
    const fetchPlan = json(fetch)
    expect(json([...fetch, '--apply', fetchPlan.confirmation]).results[0].sha).toBe(head)
    expect(json([...delegate, ids.api]).repo).toMatchObject({ sha: head, changes: backend.commits, freshness: 'fetch verificado' })
    await saveMap([])
    expect(() => run([...delegate, ids.consumidor])).toThrow('fuera del alcance')
    await saveMap([relation])
    const inventoryPath = join(local, 'inventory.json')
    const inventory = JSON.parse(await readFile(inventoryPath, 'utf8'))
    await writeFile(inventoryPath, JSON.stringify({ ...inventory, clones: clones.map(c => c.id === ids.web ? { ...c, excluded: true } : c) }))
    expect(json(args).blocked.map((r: { repo: string }) => r.repo)).toContain(ids.web)
    await writeFile(inventoryPath, JSON.stringify(inventory))
    git(other, 'branch', 'feature/QA-103')
    const changed = start(['QA-103', 'QA-104'])
    expect(changed.subtaskChange).toEqual({ added: ['QA-103', 'QA-104'], removed: [apiKey, webKey] })
    const updated = json(audit)
    expect(updated.key).toBe(key)
    expect(updated.revision).toBe(revision)
    expect(updated.scope.map((r: { path: string }) => r.path)).toEqual([other])
    expect(updated.coverage.subtasks.unresolvedKeys).toEqual(['QA-104'])
    const after = json([...delegate, ids.api, ids.otro])
    expect(after.coverage.subtasks).toEqual(updated.coverage.subtasks)
    expect(after.subtaskChange).toEqual(changed.subtaskChange)
    expect(after.packets.map((p: {repo: {id: string}}) => p.repo.id)).toEqual([ids.otro])
    expect(json(['validate', parent, '--latest']).cases[0]).toMatchObject({ id: 'C-1', criterion, status: 'PASS' })
    expect(json(['work', 'story', parent]).criterionIds).toEqual([criterion])
    const summary = run([...audit, 'summary'])
    for (const part of [parent, '| C-1 | PASS |', 'Cumple', 'Subtareas incorporadas · QA-103', 'Contrastá los resultados']) expect(summary).toContain(part)
    expect(await readFile(join(dir, 'validaciones.json'))).toEqual(validations)
    expect(await readFile(join(dir, 'hallazgos.json'))).toEqual(findings)
    expect((await readdir(join(qa, '.nexo/stories'))).filter(name => /^[a-f0-9]{64}$/.test(name))).toEqual([key])
    expect(git(api, 'rev-parse', 'HEAD')).toBe(head)
    expect(git(api, 'status', '--porcelain')).toBe('')
    git(other, 'branch', 'feature/' + parent)
    start([])
    expect(json(audit).scope[0].matchedKeys).toEqual([parent])
    expect(json(audit).coverage.subtasks).toBeUndefined()
    start()
    expect(json(audit).coverage.subtasks.metadata).toContain('ausente o incompleta')
    const child = json(['work', 'start', apiKey], jira(apiKey, { parent: { key: parent }, subtasks: [] }))
    const explicit = json(['audit', apiKey])
    expect(explicit.key).toBe(child.key)
    expect(explicit.key).not.toBe(key)
    expect(explicit.scope.map((r: { path: string }) => r.path).sort()).toEqual([api, join(products, 'consumidor')].sort())
    expect(json(['validate', apiKey]).cases).toEqual([])

    // La segunda etapa autorizó solo la API; una asociación posterior conserva ese límite.
    const secondRef = 'refs/remotes/origin/stage2'
    const deploymentCriterion = 'Mostrar el importe autorizado en el despliegue.'
    git(other, 'branch', '-d', 'feature/' + parent)
    await saveMap([])
    start([apiKey], deploymentCriterion)
    expect(json(audit).scope.map((r: { repo: string }) => r.repo)).toEqual([ids.api])
    git(api, 'branch', '-f', 'stage2', head)
    const fetchNext = [...fetch, '--next']
    expect(json([...fetchNext, '--apply', json(fetchNext).confirmation]).results[0].sha).toBe(head)
    const proof = { deployment: 'fixture-local', targets: [{ repo: ids.api, deployed: head, change: head }] }
    const advance = [...audit, 'advance']
    expect(json([...advance, '--apply', json(advance, proof).confirmation], proof).stage).toBe(2)
    start([apiKey, webKey], deploymentCriterion)
    await saveMap([relation])
    const second = json(audit)
    const outside = second.scope.find((r: { path: string }) => r.path === web)
    expect(second.stage).toBe(2)
    expect(outside.limitation).toContain('referencia autorizada')
    expect(() => run([...audit, outside.repo, 'qa', 'qa'])).toThrow('referencia autorizada')
    const secondBatch = json([...delegate, ids.api, ids.web])
    expect(secondBatch.packets).toHaveLength(1)
    expect(secondBatch.packets[0].repo).toMatchObject({ id: ids.api, ref: secondRef, sha: head, deployed: head })
    expect(secondBatch.blocked[0].reason).toContain('referencia autorizada')
    git(api, 'update-ref', secondRef, 'HEAD~1')
    expect(() => run([...delegate, ids.api])).toThrow('SHA')
    const longCriteria = Array.from({ length: 80 }, (_, i) => 'Condición ' + i + ': ' + 'verificar el importe y su moneda en el contrato.').join('\n')
    start([apiKey, webKey], longCriteria)
    const large = run([...delegate, ids.api])
    const full = json(['work', 'story', parent])
    expect(Buffer.byteLength(large)).toBeGreaterThan(4096)
    expect(JSON.parse(large)).toMatchObject({ key, storyId: parent, criteria: full.criteria, criterionIds: full.criterionIds,
      revision: expect.any(String), repo: { id: ids.api, commitKeys: backend.commitKeys, matchedKeys: backend.matchedKeys, ref, sha: head } })
    process.stdout.write('NEX-58 · bytes UTF-8 paquete API sencillo/extenso: ' + Buffer.byteLength(simple) + '/' + Buffer.byteLength(large) + '\n')
    expect(await readFile(join(dir, 'validaciones.json'))).toEqual(validations)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 180000)
