import { auditReport } from './report.js'
import { readInput } from './stories.js'
import { inspectUpstream, refreshRepo } from './refresh-repo.js'
import { progress } from './progress.js'
import { readProject } from './project.js'
import { digest, localFile } from './native.js'
import { gitRead, readRepos, verifyRepo, branchRef, type Repo } from './repos.js'
import { resolveKey, workCommand, workContext } from './work.js'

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
    const parsed = new URL(url)
    if (parsed.username || parsed.password || parsed.search) return []
    return [{ url, repository: parsed.hostname + parsed.pathname.split(/\/(?:-\/)?(?:pull|pull-requests|merge_requests)\//)[0] }]
  })
}

function remoteIdentity(address: string) {
  const ssh = /^(?:[^@/]+@)?([\w.-]+):([^/].*)$/.exec(address)
  if (ssh && !/^[A-Z]:/i.test(address)) return (ssh[1] + '/' + ssh[2]).replace(/\.git$/, '')
  if (!URL.canParse(address)) return ''
  const url = new URL(address)
  return (url.hostname + url.pathname).replace(/\.git$/, '').replace(/\/$/, '')
}

async function storyKey(root: string, reference: string) {
  if (/^[a-f0-9]{64}$/.test(reference)) return reference
  if (reference.endsWith('.md')) return JSON.parse(await workCommand(['start', 'local', reference], root)).key as string
  const config = (await readProject(root))?.config.integrations
  let identity
  if (config?.jira && /^[A-Z][A-Z0-9_]*-\d+$/.test(reference)) identity = ['jira', config.jira.instance, reference]
  if (config?.azure && /^\d+$/.test(reference)) identity = ['azure', config.azure.organization, config.azure.project, reference]
  if (identity) {
    const key = digest(JSON.stringify(identity))
    if (await localFile(root, '.nexo/stories/' + key + '/historial.json')) return key
    if (identity[0] === 'jira' && config.jira.method === 'acli')
      return JSON.parse(await workCommand(['start', 'jira', reference, '--acli'], root)).key as string
    throw new Error('Leé el ticket con el conector configurado y guardá su revisión con nexo work start ' + identity[0] + ' ' + reference + '.')
  }
  if (/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(reference) && await localFile(root, reference + '.md'))
    return JSON.parse(await workCommand(['start', reference], root)).key as string
  return resolveKey(root, reference)
}

export async function auditCommand(args: string[], root = process.cwd()) {
  const [reference, selected, baseRef, changeRef] = args
  if (args.length === 2 && ['summary', 'finding'].includes(selected)) return auditReport(root, await storyKey(root, reference), selected === 'finding' ? await readInput() : undefined)
  if (selected === 'refresh' && [4, 5].includes(args.length)) {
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
  if (![1, 4].includes(args.length)) throw new Error('Usá nexo audit IDENTIDAD [REPOSITORIO BASE CAMBIO].')
  const key = await storyKey(root, reference)
  const context = await workContext(root, key, 'functional-audit')
  const snapshot = JSON.parse((await localFile(root, context.references[0]))!.toString())
  const repos = await readRepos(root)
  if (selected && !repos.some(r => r.id === selected)) throw new Error('El repositorio no está seleccionado en nexo repos.')
  const state = await progress(root, '.nexo/stories/' + key + '/', context.revision)
  const changes = [], scope = []
  const links = reviewLinks(snapshot.story)
  const matched = new Set<string>()
  const domains: Record<string, string[]> = JSON.parse((await localFile(root, '.nexo/local/domains.json'))?.toString() ?? '{}')
  for (const repo of repos) {
    try {
      await verifyRepo(repo)
      const candidates = candidateBranches(repo, snapshot.story.id)
      const ticket = snapshot.story.id
      const commits = typeof ticket === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(ticket) ?
        gitRead(repo.path, ['log', '--all', '-n', '25', '--format=%H', '--extended-regexp', '--grep=(^|[^[:alnum:]])' + ticket + '([^[:alnum:]]|$)']).split('\n').filter(Boolean) : []
      let refresh
      try { refresh = await inspectUpstream(repo) } catch (err) { refresh = { blocked: (err as Error).message } }
      const references = []
      for (const remote of links.length ? gitRead(repo.path, ['remote']).split(/\r?\n/).filter(Boolean) : []) {
        const identity = remoteIdentity(gitRead(repo.path, ['remote', 'get-url', remote]))
        for (const link of links.filter(l => l.repository === identity)) {
          matched.add(link.url)
          references.push(link.url)
        }
      }
      const labels = (snapshot.story.metadata?.labels ?? []).filter((label: string) => Object.hasOwn(domains, label) && domains[label].includes(repo.id))
      scope.push({ repo: repo.id, path: repo.path, candidates, commits, references, labels, bases: repo.branches, refresh })
      if (selected === repo.id) {
        const comparison = compareChanges(repo, baseRef, changeRef)
        const proof = state.current.find(e => e.id === 'git-' + repo.id && e.state === 'confirmada' && e.source === 'Git local')
        let update: { head?: string; revision?: string; at?: string } = {}
        if (proof) {
          try { update = JSON.parse(proof.detail) } catch { /* La confirmación manual no acredita una sincronización. */ }
        }
        const verified = [update.head, update.revision]
        changes.push({
          ...comparison, freshness: {
            baseVerified: verified.includes(comparison.base), changeVerified: verified.includes(comparison.change),
            checkedAt: update.at, deployedVersion: 'desconocida'
          }
        })
      }
    } catch (err) {
      if (selected === repo.id) throw err
      scope.push({ repo: repo.id, limitation: (err as Error).message })
    }
  }
  return JSON.stringify({
    ...context, scope, changes, pendingRepositories: links.filter(link => !matched.has(link.url)), freshness: 'Comparación de referencias locales. Contrastá cada SHA con la actualización confirmada en progreso.json.', ...(changes.length ? {} : {
      limitation: repos.length ?
        'Confirmá la asociación de rama o PR y la base usando los candidatos y las fuentes de la historia.' :
        'Auditoría limitada a requisitos. Podés seleccionar componentes con nexo repos configure.'
    })
  }, null, 2)
}
