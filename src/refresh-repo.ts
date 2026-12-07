import { join, resolve } from 'node:path'
import { statIfPresent } from './install.js'
import { wslShare } from './wsl.js'
import { digest } from './local-files.js'
import { gitRead, verifyRepo, type Repo } from './git-repo.js'

// Comprueba la rama y el remoto antes de ofrecer una actualización explícita.
export async function refreshPlan(repo: Repo) {
  await verifyRepo(repo)
  return inspectUpstream(repo)
}

// Identifica la rama remota asociada a la rama local activa.
export async function inspectUpstream(repo: Repo) {
  const read = (...args: string[]) => gitRead(repo.path, args)
  const format = '--format=%(HEAD)%09%(refname:lstrip=2)%09%(upstream:remotename)%09%(upstream:remoteref)%09%(objectname)'
  const active = read('for-each-ref',format,'refs/heads').split(/\r?\n/).find(line => line.startsWith('*\t'))
  if (!active) throw new Error('El clon no está sobre una rama. Confirmá la rama con el QA.')
  const [,branch,remote,ref,head] = active.split('\t')
  if (!remote || remote === '.' || !/^[\w][\w.-]*$/.test(remote) || !ref?.startsWith('refs/heads/'))
    throw new Error('La rama necesita un upstream confirmado. Revisá su configuración en el clon.')
  const metadata = read('rev-parse', '--absolute-git-dir')
  const share = process.platform === 'win32' && wslShare(repo.path)
  const gitDir = share ? join('\\\\wsl.localhost', share.distro, metadata) : resolve(repo.path, metadata)
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer', 'BISECT_START']) {
    if (await statIfPresent(join(gitDir, marker))) throw new Error('Hay una operación Git en curso. Resolvela antes de actualizar.')
  }
  if (read('status', '--porcelain=v1', '--ignore-submodules=none', '--untracked-files=all')) throw new Error('El clon tiene cambios locales. Resolvelos antes de actualizar.')
  const address = read('remote', 'get-url', remote)
  if (address.includes('::') || /[?#\r\n]/.test(address) || /^https?:\/\/[^/]*@/i.test(address)) throw new Error('Revisá la identidad del remoto sin credenciales en la URL.')
  if (/^[\w+.-]+:\/\//.test(address)) {
    const url = new URL(address)
    if (!['https:', 'http:', 'file:', 'ssh:', 'git:'].includes(url.protocol) || url.password) throw new Error('Revisá el transporte e identidad del remoto.')
  }
  const confirmation = digest(JSON.stringify([repo.id, branch, remote, ref, address, head]))
  return { branch, remote, ref, address, head, confirmation }
}

// Actualiza la rama solo después de contrastar la confirmación con el plan vigente.
export async function refreshRepo(repo: Repo, confirmation: string, otherBranch?: string) {
  const plan = await refreshPlan(repo)
  if (plan.confirmation !== confirmation) throw new Error('Cambió el clon o la asociación. Volvé a confirmar rama, remoto y upstream.')
  const git = (...args: string[]) => gitRead(repo.path, ['-c', 'core.hooksPath=/dev/null', '-c', 'submodule.recurse=false', ...args])
  if (otherBranch) {
    if (otherBranch.startsWith('-')) throw new Error('Revisá la rama remota.')
    git('check-ref-format', 'refs/heads/' + otherBranch)
  }
  try {
    git('fetch', '--no-tags', '--no-recurse-submodules', plan.remote, plan.ref)
    const target = git('rev-parse', '--verify', 'FETCH_HEAD^{commit}')
    git('merge-base', '--is-ancestor', plan.head, target)
    const incoming = git('diff', '--name-only', '-z', '--no-renames', plan.head, target, '--').split('\0').filter(Boolean)
    const ignored = git('ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z').split('\0').filter(Boolean)
    if (ignored.some(item => {
      const path = item.replace(/\/$/, '')
      return incoming.some(name => name === path || name.startsWith(path + '/') || path.startsWith(name + '/'))
    })) throw new Error('Un archivo ignorado ocupa una ruta que incorpora el upstream.')
    if ((await refreshPlan(repo)).confirmation !== confirmation) throw new Error('Cambió el clon.')
    // Fijá el commit recibido para que el pull no incorpore cambios posteriores a la comprobación.
    git('pull', '--ff-only', '--no-rebase', '--no-autostash', '--no-recurse-submodules', '--no-tags', '.', target)
  } catch (error) { throw new Error('Falló la actualización fast-forward. Revisá acceso, archivos ignorados, operación en curso o divergencia. ' + (error as Error).message) }
  const head = git('rev-parse', 'HEAD')
  if (head !== git('rev-parse', 'FETCH_HEAD') || git('branch', '--show-current') !== plan.branch || git('status', '--porcelain=v1'))
    throw new Error('El clon difiere del upstream. Confirmá con el QA qué revisión corresponde.')
  let revision = head
  if (otherBranch && 'refs/heads/' + otherBranch !== plan.ref) {
    git('fetch', '--no-tags', '--no-recurse-submodules', plan.remote, 'refs/heads/' + otherBranch)
    revision = git('rev-parse', '--verify', 'FETCH_HEAD^{commit}')
  }
  return { repo: repo.id, branch: plan.branch, head, reviewBranch: otherBranch ?? plan.ref.slice(11), revision, at: new Date().toISOString() }
}
