import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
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
  const root = await mkdtemp(join(tmpdir(), 'nexo-subtareas-'))
  const qa = join(root, 'qa'), products = join(root, 'producto')
  const trace = join(root, 'git-trace.jsonl')
  const run = (args: string[], input?: unknown, tracing = false) => execFileSync(process.execPath,
    ['--require', resolve('tests/fixtures/engram.cjs'), resolve('dist/cli.js'), ...args], {
      cwd: qa, encoding: 'utf8', input: input === undefined ? '' : JSON.stringify(input), stdio: ['pipe', 'pipe', 'pipe'],
      env: tracing ? { ...process.env, GIT_TRACE2_EVENT: trace } : process.env
    })
  const json = (args: string[], input?: unknown) => JSON.parse(run(args, input))
  const start = (children?: string[]) => json(['work', 'start', parent], jira(parent, {
    summary: 'Consultar total', 'Acceptance Criteria': 'Mostrar el total confirmado.',
    subtasks: children?.map(key => ({ key, fields: {} }))
  }))
  const audit = ['audit', parent]
  try {
    await mkdir(join(qa, '.nexo/local'), { recursive: true })
    await writeFile(join(qa, '.nexo/config.yaml'), JSON.stringify({ mode: 'adopt', assistants: ['codex'], integrations: { jira: { instance: site, method: 'mcp' } } }))
    // El piloto usa el transporte local de Engram y un snapshot recibido por stdin.
    run(['memory', 'enable'])
    const names = ['api', 'web', 'otro', 'excluido']
    const api = join(products, 'api'), web = join(products, 'web'), other = join(products, 'otro')
    const ref = 'refs/remotes/origin/qa'
    for (const name of names) {
      const path = join(products, name)
      await mkdir(path, { recursive: true })
      git(path, 'init', '-qb', 'qa')
      git(path, 'commit', '--allow-empty', '-qm', 'base')
      git(path, 'remote', 'add', 'origin', '.')
      git(path, 'update-ref', ref, 'HEAD')
    }
    git(api, 'branch', 'feature/' + apiKey)
    git(web, 'branch', 'feature/' + webKey)
    git(other, 'branch', 'feature/QA-1010')
    git(other, 'commit', '--allow-empty', '-qm', 'QA-1010 OTRO_QA-101 QA-102A')
    git(join(products, 'excluido'), 'branch', 'feature/' + apiKey)
    const clones = (await discoverRepos(products)).map(repo => ({ ...repo, localOrder: [ref], refs: [ref],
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
    expect(coverage).toMatchObject({ searched: 3, excluded: 1 })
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
    expect(commits).toHaveLength(2)
    const backend = commits.find((r: { path: string }) => r.path === api)
    expect(backend.candidates).toEqual([])
    expect(backend.commits).toEqual([head, git(api, 'rev-parse', 'HEAD~1')])
    expect(backend.commitKeys).toEqual([[apiKey, webKey], [apiKey]])
    expect(backend.integrated).toEqual([])
    expect(result).not.toContain('detalle privado')
    expect(Buffer.byteLength(result)).toBeLessThan(10000)
    expect(commits.find((r: { path: string }) => r.path === web).matchedKeys).toEqual([webKey])
    git(other, 'branch', 'feature/QA-103')
    const changed = start(['QA-103', 'QA-104'])
    expect(changed.subtaskChange).toEqual({ added: ['QA-103', 'QA-104'], removed: [apiKey, webKey] })
    const updated = json(audit)
    expect(updated.key).toBe(key)
    expect(updated.revision).toBe(revision)
    expect(updated.scope.map((r: { path: string }) => r.path)).toEqual([other])
    expect(updated.coverage.subtasks.unresolvedKeys).toEqual(['QA-104'])
    expect(json(['validate', parent, '--latest']).cases[0]).toMatchObject({ id: 'C-1', criterion, status: 'PASS' })
    expect(json(['work', 'story', parent]).criterionIds).toEqual([criterion])
    const summary = run([...audit, 'summary'])
    for (const part of [parent, 'C-1 · PASS', 'Cumple', 'Subtareas incorporadas · QA-103', 'Contrastá los resultados']) expect(summary).toContain(part)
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
    expect(explicit.scope.map((r: { path: string }) => r.path)).toEqual([api])
    expect(json(['validate', apiKey]).cases).toEqual([])

    // La segunda etapa autorizó solo la API; una asociación posterior conserva ese límite.
    const target = { repo: clones.find(r => r.path === api)!.id, ref, sha: head, deployed: head }
    await writeFile(join(dir, 'stages.json'), JSON.stringify({ [revision]: { first: [target], next: [target] } }))
    start([webKey])
    const second = json(audit)
    const outside = second.scope.find((r: { path: string }) => r.path === web)
    expect(second.stage).toBe(2)
    expect(outside.limitation).toContain('referencia autorizada')
    expect(() => run([...audit, outside.repo, 'qa', 'qa'])).toThrow('referencia autorizada')
    expect(await readFile(join(dir, 'validaciones.json'))).toEqual(validations)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 90000)
