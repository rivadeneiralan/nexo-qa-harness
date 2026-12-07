import { isAbsolute, join } from 'node:path'
import { digest, localFile } from './local-files.js'
import { gitRead, verifyRepo } from './git-repo.js'
import { listRemotes, loadInventory, type Clone } from './repo-inventory.js'
import { associations, readMap, validationOrder } from './component-map.js'
import { writePrivate } from './private.js'
import { statIfPresent } from './install.js'
import { wslShare } from './wsl.js'

export interface Sync { repo: string; ref: string; sha: string; endpoint: string; at: string }
interface FailedFetch { failedAt: string; previous?: Sync }
const syncKey = (repo: string, ref: string) => 'fetch-' + digest(JSON.stringify([repo, ref]))
// Contrasta el SHA local con la última actualización autorizada de la referencia.
export async function freshness(root: string, clone: Clone, ref: string) {
  const raw = await localFile(root, '.nexo/local/' + syncKey(clone.id, ref) + '.json')
  const record: Sync | FailedFetch | undefined = raw && JSON.parse(raw.toString())
  const failed = record && 'failedAt' in record ? record : undefined
  const last = record && 'sha' in record ? record : failed?.previous
  const sha = gitRead(clone.path, ['show-ref', '--verify', '--hash', ref])
  const remote = clone.remotes.find(r => ref.startsWith('refs/remotes/' + r.name + '/'))
  const actual = listRemotes(clone).find(r => r.name === remote?.name)
  const verified = !failed && !!actual && last?.sha === sha && last.endpoint === actual.endpoint && last.endpoint === remote?.endpoint
  return { ref, sha, status: verified ? 'fetch verificado' : 'caché local', at: verified ? last?.at : undefined, failedAt: failed?.failedAt }
}
// Consulta la fecha local de FETCH_HEAD como indicio de actividad.
export async function fetchHeadDate(repo: Clone) {
  const path = gitRead(repo.path, ['rev-parse', '--path-format=absolute', '--git-path', 'FETCH_HEAD'])
  const share = wslShare(repo.path)
  const local = share && process.platform === 'win32' ? join('\\\\wsl.localhost', share.distro, path) : path
  return (await statIfPresent(local))?.mtime.toISOString()
}

function endpoint(clone: Clone, ref: string) {
  const match = /^refs\/remotes\/([\w.-]+)\/(.+)$/.exec(ref)
  if (!match || match[2] === 'HEAD') throw new Error('Confirmá una referencia remota completa para esta etapa.')
  const [, remote, branch] = match
  const saved = clone.remotes.find(r => r.name === remote)
  if (!saved || listRemotes(clone).find(r => r.name === remote)?.endpoint !== saved.endpoint) throw new Error('Cambió el remoto. Revisá el inventario y confirmá su identidad.')
  const git = (...args: string[]) => gitRead(clone.path, args)
  git('check-ref-format', ref)
  const address = git('remote', 'get-url', remote)
  if (/[\r\n?#]|::/.test(address) || address.startsWith('-') || git('ls-remote', '--get-url', address) !== address)
    throw new Error('Revisá el transporte o la reescritura del remoto.')
  if (/^[a-z][\w+.-]*:\/\//i.test(address)) {
    const url = new URL(address)
    if (!['https:', 'http:', 'ssh:', 'file:', 'git:'].includes(url.protocol) || url.password || url.protocol !== 'ssh:' && url.username) throw new Error('Revisá el transporte y las credenciales del remoto.')
  } else if (!isAbsolute(address) && !/^(?:[\w.-]+@)?[\w.-]+:[\w./-]+$/.test(address)) throw new Error('Confirmá una ubicación local absoluta o un remoto Git reconocido.')
  const localConfig = git('config', '--local', '--includes', '--name-only', '--list').split(/\r?\n/)
  if (localConfig.some(k => /^(?:core\.(?:sshcommand|gitproxy|alternaterefscommand)|credential(?:\..*)?\.helper|uploadpack\.|remote\..*\.(?:vcs|uploadpack)|include(?:if)?\.)/i.test(k)))
    throw new Error('Revisá la configuración ejecutable de transporte del clon.')
  const symbolic = git('for-each-ref', '--format=%(refname)%09%(symref)', ref).split(/\r?\n/).some(row => { const [name, target] = row.split('\t'); return name === ref && !!target })
  if (symbolic || git('worktree', 'list', '--porcelain').split(/\r?\n/).includes('branch ' + ref)) throw new Error('La referencia de destino corresponde a una rama activa o simbólica.')
  return { address, remote, branch, fingerprint: saved.endpoint }
}

// Limita la actualización a las referencias autorizadas y conserva el árbol de trabajo.
export async function fetchCommand(root: string, args: string[]) {
  const inventory = await loadInventory(root)
  if (!inventory) throw new Error('Relevá las raíces con nexo repos configure antes del fetch.')
  const current = await readMap(root)
  const links = associations(current.map, inventory.clones, current.bindings)
  const flags = [...args]
  const confirmation = flags.includes('--apply') ? flags.splice(flags.indexOf('--apply')) : []
  if (confirmation.length && confirmation.length !== 2) throw new Error('Indicá la confirmación del plan de fetch.')
  const stage = flags.includes('--next') ? 2 : 1
  if (stage === 2) flags.splice(flags.indexOf('--next'), 1)
  const available = inventory.clones.filter(c => !c.excluded)
  const clones = flags.join(' ') === '--all' ? available : flags.map(id => {
    const c = available.find(c => c.id === id)
    if (!c) throw new Error('Elegí IDs del inventario o --all para sincronizar todos.')
    return c
  })
  if (!clones.length || new Set(clones).size !== clones.length) throw new Error('Indicá un alcance de fetch sin duplicados.')
  const plan = await Promise.all(clones.map(async c => {
    const link = links.find(a => a.repo === c.id)
    const component = current.map.components.find(item => item.id === link?.component)
    const ref = validationOrder(c, current.map, component)[stage - 1]
    try {
      await verifyRepo(c)
      const target = endpoint(c, ref ?? '')
      return { repo: c.id, ref, remote: target.remote, destination: c.remotes.find(r => r.name === target.remote)?.identity ?? (isAbsolute(target.address) ? target.address : target.remote), endpoint: target.fingerprint }
    } catch (error) { return { repo: c.id, ref, error: (error as Error).message } }
  }))
  const token = digest(JSON.stringify([root, stage, flags, plan]))
  if (!confirmation.length) return JSON.stringify({ plan, stage, confirmation: token }, null, 2)
  if (confirmation[1] !== token) throw new Error('Cambió el alcance del fetch. Volvé a confirmar el plan.')
  const results = []
  for (const [i, row] of plan.entries()) {
    if (row.error || !row.ref) { results.push(row); continue }
    const c = clones[i]
    try {
      const target = endpoint(c, row.ref)
      const refspec = '+refs/heads/' + target.branch + ':' + row.ref
      gitRead(c.path, ['-c', 'core.hooksPath=/dev/null', '-c', 'submodule.recurse=false', 'fetch', '--no-recurse-submodules', '--no-tags',
        '--no-prune', '--no-auto-maintenance', '--no-write-commit-graph', '--no-write-fetch-head', '--refmap=', '--', target.address, refspec])
      const result: Sync = { repo: c.id, ref: row.ref, sha: gitRead(c.path, ['show-ref', '--verify', '--hash', row.ref]), endpoint: target.fingerprint, at: new Date().toISOString() }
      await writePrivate(root, syncKey(c.id, row.ref), result)
      results.push(result)
    } catch {
      const key = syncKey(c.id, row.ref)
      const old = await localFile(root, '.nexo/local/' + key + '.json')
      const saved: Sync | FailedFetch | undefined = old && JSON.parse(old.toString())
      await writePrivate(root, key, { failedAt: new Date().toISOString(), previous: saved && ('sha' in saved ? saved : saved.previous) }, old ?? null)
      results.push({ repo: c.id, ref: row.ref, error: 'No se pudo sincronizar esta referencia. Revisá acceso, rama y configuración Git.' })
    }
  }
  return JSON.stringify({ results, stage }, null, 2)
}
