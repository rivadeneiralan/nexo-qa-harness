import type { Story } from './stories.js'
import { recall, verifyKnowledge } from './learnings.js'
import { auditReport, saveFinding } from './report.js'
import { readMutation } from './json-input.js'
import { fetchHeadDate, freshness } from './fetch-refs.js'
import { advance, recordFirst } from './audit-stage.js'
import { readMap, associations, validationOrder, sourceReview } from './component-map.js'
import { loadInventory, remoteIdentity, listRemotes, type Clone } from './repo-inventory.js'
import { refreshPlan, refreshRepo } from './refresh-repo.js'
import { progress } from './progress.js'
import { readProject } from './project.js'
import { digest, localFile } from './local-files.js'
import { gitRead, readRepos, verifyRepo, branchRef, type Repo } from './repos.js'
import { resolveKey, storyTopics, startStory, workContext } from './work.js'

function commitFor(repo: Repo, ref: string) {
  const git = (...args: string[]) => gitRead(repo.path, args)
  if (/^refs\/(heads|remotes|tags)\//.test(ref)) {
    git('check-ref-format', ref)
    return git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
  }
  if (/^[0-9a-f]{4,64}$/i.test(ref)) {
    const objects = git('rev-parse', '--disambiguate=' + ref).split('\n').filter(Boolean)
    if (objects.length > 1) throw new Error('El SHA corto es ambiguo. Indicá el commit completo.')
    if (objects.length) return git('rev-parse', '--verify', objects[0] + '^{commit}')
  }
  const tag = 'refs/tags/' + ref
  const tagged = git('for-each-ref', '--format=%(refname)', 'refs/tags').split(/\r?\n/).includes(tag)
  let branch
  try { branch = branchRef(repo, ref).commit } catch (err) {
    if (!tagged || !(err as Error).message.startsWith('Rama ausente')) throw err
  }
  if (!tagged) return branch!
  const commit = git('rev-parse', '--verify', tag + '^{commit}')
  if (branch && branch !== commit) throw new Error('Rama y tag difieren. Indicá la referencia completa.')
  return commit
}

// Compara commits desde su base común sin cambiar la rama ni el árbol de trabajo.
export function compareChanges(repo: Repo, baseRef: string, changeRef: string) {
  const base = commitFor(repo, baseRef), change = commitFor(repo, changeRef)
  const ancestors = gitRead(repo.path, ['merge-base', '--all', base, change]).split('\n')
  if (ancestors.length !== 1) throw new Error('La base común es ambigua. Confirmá el rango que querés revisar.')
  const ancestor = ancestors[0]
  const paths = gitRead(repo.path, ['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-only', '-z', ancestor, change, '--'])
  const commits = gitRead(repo.path, ['rev-list', ancestor + '..' + change, '--']).split('\n').filter(Boolean)
  return { repo: repo.id, baseRef, base, changeRef, change, ancestor, commits, files: paths.split('\0').filter(Boolean) }
}

function candidateBranches(repo: Repo, ticket: string | undefined) {
  if (!ticket || !/^[A-Za-z0-9_-]+$/.test(ticket)) return []
  const pattern = new RegExp('(?:^|[^a-z0-9])' + ticket + '(?:$|[^a-z0-9])', 'i')
  return gitRead(repo.path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes'])
    .split(/\r?\n/).filter(name => !name.endsWith('/HEAD') && pattern.test(name))
}

function reviewLinks(story: unknown) {
  const links = JSON.stringify(story).match(/https?:\/\/[^\s"<>\\)]+\/(?:pull|pull-requests|merge_requests)\/\d+/g) ?? []
  return [...new Set(links)].flatMap(url => {
    if (!URL.canParse(url)) return []
    const parsed = new URL(url)
    if (parsed.username || parsed.password || parsed.search) return []
    return [{ url, repository: remoteIdentity(parsed.origin + parsed.pathname.split(/\/(?:-\/)?(?:pull|pull-requests|merge_requests)\//)[0]) }]
  })
}

// Busca indicios de la historia solo en las referencias locales del clon autorizado.
function ticketEvidence(repo: Repo, ticket: string | undefined, reviews: ReturnType<typeof reviewLinks>, indexed: boolean) {
  const candidates = candidateBranches(repo, ticket)
  const commits = typeof ticket === 'string' && /^(?:[A-Z][A-Z0-9_]*-\d+|\d+)$/.test(ticket) ?
    gitRead(repo.path, ['log', '--branches', '--remotes', '--format=%H', '--extended-regexp', '--grep=(^|[^[:alnum:]])' + ticket + '([^[:alnum:]]|$)']).split(/\r?\n/).filter(Boolean) : []
  const remotes = reviews.length || indexed ? listRemotes(repo) : []
  const references = reviews.filter(link => link.repository && remotes.some(r => r.identity === link.repository)).map(link => link.url)
  return { candidates, commits, references }
}

async function storyKey(root: string, reference: string) {
  if (/^[a-f0-9]{64}$/.test(reference)) return reference
  if (reference.endsWith('.md')) return (await startStory(root, ['local', reference])).key
  const config = (await readProject(root))?.config.integrations
  let identity
  if (config?.jira?.instance && /^[A-Z][A-Z0-9_]*-\d+$/.test(reference)) identity = ['jira', config.jira.instance, reference]
  if (config?.azure && /^\d+$/.test(reference)) identity = ['azure', config.azure.organization, config.azure.project, reference]
  if (identity) {
    const key = digest(JSON.stringify(identity))
    if (await localFile(root, '.nexo/stories/' + key + '/historial.json')) return key
    if (identity[0] === 'jira' && config?.jira?.method === 'acli')
      return (await startStory(root, ['jira', reference, '--acli'])).key
    throw new Error('Leé el ticket con el conector configurado y guardá su revisión con nexo work start ' + identity[0] + ' ' + reference + '.')
  }
  if (/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(reference) && await localFile(root, reference + '.md'))
    return (await startStory(root, [reference])).key
  return resolveKey(root, reference)
}

// Reúne referencias locales, etiquetas y dependencias antes de comparar commits.
async function findCandidates(root: string, story: Story, selected?: string) {
  const inventory = await loadInventory(root)
  const repos = await readRepos(root)
  if (selected && !repos.some(r => r.id === selected)) throw new Error('El repositorio no está seleccionado en nexo repos.')
  const { map, bindings } = await readMap(root)
  const links = associations(map, inventory?.clones ?? [], bindings)
  const reviews = reviewLinks(story)
  const rawLabels = story.metadata?.labels
  const storyLabels = Array.isArray(rawLabels) ? rawLabels.filter((v): v is string => typeof v === 'string') : []
  const matched = new Set<string>()
  const domains: Record<string, string[]> = JSON.parse((await localFile(root, '.nexo/local/domains.json'))?.toString() ?? '{}')
  const limitations: { repo: string; detail: string }[] = [], pending: { component: string; reason: string }[] = []
  let searched = 0
  const rows = []
  for (const repo of repos) {
    try {
      await verifyRepo(repo)
      const clone = inventory?.clones.find(c => c.id === repo.id)
      const component = map.components.find(c => links.some(l => l.component === c.id && l.repo === repo.id))
      const unresolved = links.filter(l => l.candidates.includes(repo.id) && !l.repo)
      const alternate = links.some(l => l.repo && l.repo !== repo.id && l.candidates.includes(repo.id))
      const { candidates, commits, references } = ticketEvidence(repo, story.id, reviews, Boolean(clone))
      for (const url of references) matched.add(url)
      const labels = storyLabels.filter(l => domains[l]?.includes(repo.id) || component?.labels.includes(l))
      const direct = !!(candidates.length || commits.length || references.length || repo.id === selected)
      searched++
      if (!component && (unresolved.length || alternate)) {
        if (selected === repo.id) throw new Error('Confirmá la asociación de esta copia en el mapa antes de compararla.')
        if (direct || labels.length) for (const link of unresolved)
          if (!pending.some(p => p.component === link.component)) pending.push({ component: link.component, reason: link.status })
        continue
      }
      rows.push({
        repo: repo.id, path: repo.path, component: component?.id, clone, configured: clone ? validationOrder(clone, map, component) : repo.branches,
        candidates, commits, references, labels, direct
      })
    } catch (error) {
      if (selected === repo.id) throw error
      limitations.push({ repo: repo.id, detail: (error as Error).message })
    }
  }
  const relevant = new Set(rows.filter(r => r.direct || r.labels.length).map(r => r.component))
  const dependencies = map.relations.filter(link => relevant.has(link.from) || relevant.has(link.to))
  const related = new Set(dependencies.flatMap(l => [l.from, l.to]))
  for (const link of links) {
    if (!link.repo && !pending.some(p => p.component === link.component) && (related.has(link.component) || map.components.find(c => c.id === link.component)?.labels.some(l => storyLabels.includes(l))))
      pending.push({ component: link.component, reason: link.status })
  }
  return { inventory, repos, map, reviews, matched, rows, dependencies, related, pending, searched, limitations }
}

// Relaciona la historia con sus clones y registra las comparaciones autorizadas.
export async function auditCommand(args: string[], root = process.cwd()) {
  const [reference, selected, baseRef, changeRef] = args
  if (args.length === 2 && selected === 'summary') return auditReport(root, await storyKey(root, reference))
  if (selected === 'finding' && (args.length === 2 || args.length === 3 && baseRef === '--full')) {
    const key = await storyKey(root, reference)
    const input = await readMutation()
    const saved = await saveFinding(root, key, input)
    if (baseRef === '--full') return auditReport(root, key)
    if (Array.isArray(input)) return JSON.stringify(saved)
    return JSON.stringify({ ...saved, next: 'nexo audit ' + reference + ' summary' })
  }
  if (selected === 'advance') {
    const key = await storyKey(root, reference)
    const context = await workContext(root, key)
    return advance(root, key, context.functional, args.slice(2))
  }
  if ((selected === 'pull' || selected === 'refresh') && args.length === 3) {
    const repo = (await readRepos(root)).find(c => c.id === baseRef)
    if (!repo) throw new Error('Elegí un clon autorizado.')
    const { address, ...plan } = await refreshPlan(repo)
    return JSON.stringify(plan)
  }
  if ((selected === 'pull' || selected === 'refresh') && [4, 5].includes(args.length)) {
    const key = await storyKey(root, reference)
    const context = await workContext(root, key)
    const repo = (await readRepos(root)).find(r => r.id === baseRef)
    if (!repo) throw new Error('Elegí un clon seleccionado en nexo repos.')
    const event = { id: 'git-' + repo.id, kind: 'asociación', revision: context.revision, source: 'Git local' }
    try {
      const result = await refreshRepo(repo, changeRef, args[4])
      await progress(root, '.nexo/stories/' + key + '/', context.revision, { ...event, state: 'confirmada', detail: JSON.stringify(result), next: 'Compará las revisiones verificadas.' })
      return JSON.stringify(result, null, 2)
    } catch (err) {
      await progress(root, '.nexo/stories/' + key + '/', context.revision, { ...event, state: 'candidata', detail: (err as Error).message, next: 'Resolvé el bloqueo del clon.' })
      throw err
    }
  }
  if (![1, 4].includes(args.length)) throw new Error('Usá nexo audit CLAVE [REPO auto|BASE CAMBIO].')
  if (selected) await verifyKnowledge(root)
  const key = await storyKey(root, reference)
  const context = await workContext(root, key, 'functional-audit', false)
  const snapshot = JSON.parse((await localFile(root, context.references[0]))!.toString())
  const { inventory, repos, map, reviews, matched, rows, dependencies, related, pending, searched, limitations } =
    await findCandidates(root, snapshot.story, selected)
  const changes = []
  const scope = [], targets = []
  for (const row of rows) {
    const { direct, configured, clone, ...publicRow } = row
    if (!direct && !row.labels.length && !related.has(row.component ?? '')) continue
    const repo = repos.find(r => r.id === row.repo)!
    const deployment = context.stageRecord?.next?.find(target => target.repo === repo.id)
    let ref = deployment?.ref ?? configured[context.stage - 1]
    let status: Awaited<ReturnType<typeof freshness>> | undefined, limitation: string | undefined
    try {
      if (!ref) throw new Error('Confirmá el orden de validación de las ramas remotas.')
      if (!ref.startsWith('refs/remotes/')) {
        const matches = gitRead(repo.path, ['for-each-ref', '--format=%(refname)', 'refs/remotes']).split(/\r?\n/).filter(r => r.split('/').slice(3).join('/') === ref || r.slice(13) === ref)
        if (matches.length !== 1) throw new Error('Referencia remota ausente o ambigua. Confirmá el remoto y la rama.')
        ref = matches[0]
      }
      const active = clone ?? { ...repo, remotes: listRemotes(repo) } as Clone
      const actual = listRemotes(repo)
      if (!active.remotes.some(r => ref.startsWith('refs/remotes/' + r.name + '/') && actual.some(a => a.name === r.name && a.endpoint === r.endpoint)))
        throw new Error('Revisá el remoto en el inventario.')
      status = await freshness(root, active, ref)
      const integrated = row.commits.filter(commit => {
        try { gitRead(repo.path, ['merge-base', '--is-ancestor', commit, status!.sha]); return true } catch { return false }
      })
      targets.push({ component: row.component, repo: repo.id, ref, sha: status.sha, changes: integrated })
    } catch (error) { limitation = (error as Error).message }
    const item = map.components.find(c => c.id === row.component)
    const review = clone && item ? await sourceReview(root, clone, map, item) : undefined
    scope.push({
      ...publicRow, review, integrated: targets.find(t => t.repo === repo.id)?.changes ?? [], bases: configured, deployed: deployment?.deployed, ref: status?.ref, freshness: status, fetchHeadAt: clone ? await fetchHeadDate(clone) : undefined,
      association: direct ? 'directa' : row.labels.length ? 'hipótesis' : 'dependencia confirmada', limitation
    })
    if (selected === repo.id) {
      if (baseRef === 'auto' && !status) throw new Error(limitation)
      const next = configured[1]
      if (context.stage === 1 && next && [baseRef, changeRef].some(r => r === next || 'refs/remotes/' + r === next || r === next.split('/').slice(3).join('/'))) throw new Error('Autorizá el avance antes de validar la segunda etapa.')
      const comparison = compareChanges(repo, baseRef === 'auto' ? status!.ref : baseRef, changeRef)
      const verified = (r: string, sha: string) => status?.status === 'fetch verificado' && r === status.ref && sha === status.sha
      changes.push({
        ...comparison, freshness: {
          baseVerified: verified(comparison.baseRef, comparison.base), changeVerified: verified(comparison.changeRef, comparison.change),
          checkedAt: status?.at, deployedVersion: deployment?.deployed ?? 'desconocida'
        }
      })
      if (clone) await progress(root, '.nexo/stories/' + key + '/', context.revision, {
        id: 'git-' + repo.id, kind: 'asociación', state: 'confirmada',
        revision: context.revision, detail: 'Comparación ' + comparison.base + ' / ' + comparison.change, source: 'Git local', next: 'Contrastá el contrato y sus consumidores.'
      })
    }
  }
  if (!selected) context.antecedents = await recall(root, storyTopics(snapshot.story, scope.map(row => row.component)))
  if (context.stage === 1) await recordFirst(root, key, context.functional, targets)
  return JSON.stringify({
    ...context, scope, changes, dependencies, pending,
    pendingRepositories: reviews.filter(l => !matched.has(l.url)).map(l => ({
      ...l, component: map.components.find(c => c.identity === l.repository)?.id,
      next: 'Indicá la ubicación del clon o confirmá la asociación del componente.'
    })),
    coverage: {
      known: inventory?.clones.length ?? repos.length, searched, excluded: inventory?.clones.filter(c => c.excluded).length ?? 0,
      absent: inventory?.clones.filter(c => c.absent).map(c => c.id) ?? [], warnings: inventory?.warnings ?? [], limitations
    },
    freshness: 'FETCH_HEAD es un indicio local. Verificá la referencia efectiva y el despliegue por separado.',
    limitation: !scope.length ? 'Sin candidatos en las referencias consultadas. Podés solicitar nexo repos fetch --all para comprobar el inventario autorizado.' : undefined
  }, null, 2)
}
