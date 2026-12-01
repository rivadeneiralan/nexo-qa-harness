import { readProject } from './project.js'
import { digest, localFile } from './native.js'
import { gitRead, readRepos, verifyRepo, branchRef, type Repo } from './repos.js'
import { workCommand, workContext } from './work.js'

function commitFor(repo: Repo, ref: string) {
  if (/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(ref)) return gitRead(repo.path, ['rev-parse', '--verify', ref + '^{commit}'])
  return branchRef(repo, ref).commit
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
  throw new Error('Indicá el ID del ticket de la integración configurada, un archivo Markdown local o la identidad de la historia.')
}

export async function auditCommand(args: string[], root = process.cwd()) {
  const [reference, selected, baseRef, changeRef] = args
  if (![1, 4].includes(args.length)) throw new Error('Usá nexo audit IDENTIDAD [REPOSITORIO BASE CAMBIO].')
  const key = await storyKey(root, reference)
  const context = await workContext(root, key, 'functional-audit')
  const snapshot = JSON.parse((await localFile(root, context.references[0]))!.toString())
  const repos = await readRepos(root)
  if (selected && !repos.some(r => r.id === selected)) throw new Error('El repositorio no está seleccionado en nexo repos.')
  const changes = [], scope = []
  for (const repo of repos) {
    try {
      await verifyRepo(repo)
      const candidates = candidateBranches(repo, snapshot.story.id)
      scope.push({ repo: repo.id, path: repo.path, candidates, bases: repo.branches })
      if (selected === repo.id) changes.push(compareChanges(repo, baseRef, changeRef))
    } catch (err) {
      if (selected === repo.id) throw err
      scope.push({ repo: repo.id, limitation: (err as Error).message })
    }
  }
  return JSON.stringify({ ...context, scope, changes, ...(changes.length ? {} : { limitation: repos.length ?
    'Confirmá la asociación de rama o PR y la base usando los candidatos y las fuentes de la historia.' :
    'Auditoría limitada a requisitos. Podés seleccionar componentes con nexo repos configure.' }) }, null, 2)
}
