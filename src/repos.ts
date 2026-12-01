import { spawnSync } from 'node:child_process'
import { readdir, realpath } from 'node:fs/promises'
import { wslShare, repoFolder } from './wsl.js'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { multiselect, text } from '@clack/prompts'
import { answer } from './ui.js'
import { digest, localFile } from './native.js'
import { statIfPresent } from './install.js'
import { readProject } from './project.js'
import { privateDir, writePrivate } from './private.js'

export interface Repo { id: string; path: string; branches: string[] }

export function gitRead(path: string, args: string[]) {
  const env = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY'])
    Reflect.deleteProperty(env, key)
  const share = process.platform === 'win32' && wslShare(path)
  const command = share ? 'wsl.exe' : 'git'
  const gitArgs = share ? ['--distribution', share.distro, '--exec', 'env', 'GIT_NO_LAZY_FETCH=1',
    'GIT_OPTIONAL_LOCKS=0', 'GIT_TERMINAL_PROMPT=0', 'git', '-C', share.path, ...args] : ['-C', path, ...args]
  const result = spawnSync(command, gitArgs, { encoding: 'utf8', env, timeout: share ? 30000 : 8000,
    maxBuffer: 2 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  if (result.status !== 0 && /dubious ownership/i.test(result.stderr ?? ''))
    throw new Error('Git no reconoce al propietario de este clon. Confirmá la ubicación y revisá su confianza en la sesión actual.')
  if (result.status !== 0 && /permission denied|access is denied|authentication failed/i.test(result.stderr ?? ''))
    throw new Error('Git denegó el acceso. Revisá los permisos del clon y la sesión autorizada para el remoto.')
  if (share && result.status !== 0) throw new Error('Revisá la distribución con wsl -l -q, el acceso a la carpeta y la referencia con Git dentro de ' + share.distro + '.')
  if (result.status !== 0) throw new Error('Git no pudo consultar la ruta o referencia. Revisá el acceso a ' + path)
  return result.stdout.trimEnd()
}
function repoId(path: string) {
  if (process.platform !== 'win32') return digest(path)
  const share = wslShare(path)
  return digest(share ? share.distro.toLowerCase() + ':' + share.path : path.toLowerCase())
}

function matchesRepo(path: string, id: string) {
  return repoId(path) === id || process.platform === 'win32' && !!wslShare(path) && digest(path.toLowerCase()) === id
}

async function realFolder(path: string) {
  try { return await realpath(path) } catch (err) {
    const share = process.platform === 'win32' && wslShare(path)
    if (!share) throw err
    // Algunos recursos UNC admiten lectura pero no la consulta nativa de ruta final de Windows.
    const result = spawnSync('wsl.exe', ['--distribution', share.distro, '--exec', 'realpath', '-e', '--', share.path],
      { encoding: 'utf8', timeout: 30000, windowsHide: true })
    const linux = result.stdout?.trimEnd()
    if (result.status !== 0 || !linux?.startsWith('/')) throw err
    return join('\\\\wsl.localhost', share.distro, linux)
  }
}

export async function verifyRepo(repo: Repo) {
  const invalid = 'Revisá la ubicación del repositorio en nexo repos configure.'
  if (!isAbsolute(repo.path) || !matchesRepo(await realFolder(repo.path), repo.id) || !await statIfPresent(join(repo.path, '.git'))) throw new Error(invalid)
  const top = gitRead(repo.path, ['rev-parse', '--show-toplevel'])
  const share = process.platform === 'win32' && wslShare(repo.path)
  if (share ? share.path !== top : repoId(await realpath(top)) !== repo.id) throw new Error(invalid)
}

export async function discoverRepos(folder: string) {
  const root = await realFolder(folder).catch(() => { throw new Error(wslShare(folder) ? 'No pudimos abrir la carpeta de WSL. Revisá el nombre con wsl -l -q y probá abrir la ruta en el Explorador.' : 'No pudimos abrir la carpeta indicada. Revisá la ruta y el acceso.') })
  if (dirname(root) === root) throw new Error('Elegí la carpeta que agrupa tus repositorios dentro de la unidad.')
  const paths = [root]
  const repos: Repo[] = []
  while (paths.length) {
    const path = paths.pop()!
    try {
      const entries = await readdir(path, { withFileTypes: true })
      if (entries.some(entry => entry.name === '.git')) {
        const repo = { path, id: repoId(path), branches: [] }
        await verifyRepo(repo)
        repos.push(repo)
        if (path !== root) continue
      }
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.isSymbolicLink() && !['.git', 'node_modules', '.venv'].includes(entry.name))
          paths.push(join(path, entry.name))
      }
    } catch (err) {
      if (path === root) throw err
      console.log('No pudimos consultar ' + path + '. ' + (err as Error).message)
    }
  }
  return repos.sort((a, b) => a.path.localeCompare(b.path))
}

function branchName(name: string) {
  return !!name && !name.startsWith('-') && name !== 'HEAD' && !name.startsWith('refs/') &&
    spawnSync('git', ['check-ref-format', 'refs/heads/' + name], { windowsHide: true, stdio: 'ignore' }).status === 0
}

export function branchRef(repo: Repo, name: string) {
  if (!branchName(name)) throw new Error('Nombre de rama inválido.')
  const refs = gitRead(repo.path, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes'])
    .split(/\r?\n/).map(line => line.split(' ')).filter(([ref]) =>
      ref === 'refs/heads/' + name || ref.startsWith('refs/remotes/') && !ref.endsWith('/HEAD') &&
      (ref.slice(13) === name || ref.split('/').slice(3).join('/') === name))
  if (!refs.length) throw new Error('Rama ausente: ' + name)
  if (new Set(refs.map(r => r[1])).size > 1) throw new Error('Referencia ambigua: ' + name + '. Indicá la rama remota o el commit exacto para la auditoría.')
  return { name, ref: refs[0][0], commit: refs[0][1] }
}

export async function readRepos(root: string): Promise<Repo[]> {
  const raw = await localFile(root, privateDir + 'repos.json')
  if (!raw) return []
  try {
    const list = JSON.parse(raw.toString())
    if (Array.isArray(list) && list.every(r => r && typeof r.path === 'string' && isAbsolute(r.path) &&
      matchesRepo(r.path, r.id) && Array.isArray(r.branches) && [1, 2].includes(r.branches.length) && r.branches.every(branchName))) return list
  } catch { /* El diagnóstico se muestra sin volcar rutas ni JSON. */ }
  throw new Error('Revisá la configuración local de repositorios.')
}

export async function repoReport(repos: Repo[]) {
  const rows = []
  for (const repo of repos) {
    try {
      await verifyRepo(repo)
      const branches = repo.branches.map(name => {
        try { return branchRef(repo, name) } catch (err) { return { name, error: (err as Error).message } }
      })
      rows.push({ ...repo, branches })
    } catch (err) { rows.push({ ...repo, error: 'Repositorio inaccesible o movido. ' + (err as Error).message }) }
  }
  return rows
}

export function summarizeRepos(rows: Awaited<ReturnType<typeof repoReport>>) {
  if (!rows.length) return 'Sin repositorios del producto seleccionados.'
  const lines = ['Repositorios del producto seleccionados: ' + rows.length + '. Detalle en nexo repos.']
  for (const row of rows) {
    if ('error' in row) {
      lines.push(row.path + ' — ' + row.error)
      continue
    }
    for (const branch of row.branches) {
      if ('error' in branch) lines.push(row.path + ' — ' + branch.error)
    }
  }
  return lines.join('\n')
}

async function askBranches(defaults: string[] = []) {
  const first = answer(await text({ message: '¿Cuál es la primera rama que utilizás para realizar pruebas?',
    placeholder: 'develop, dev, integration…', initialValue: defaults[0], validate: v => branchName(v ?? '') ? undefined : 'Indicá una rama válida.' }))
  const second = answer(await text({ message: '¿Cuál es la segunda rama que utilizás para realizar pruebas?',
    placeholder: 'Opcional, por ejemplo qa o staging', initialValue: defaults[1], defaultValue: '',
    validate: v => !v || branchName(v) ? undefined : 'Indicá una rama válida.' }))
  return second ? [first, second] : [first]
}

export async function chooseRepos(root: string, existing: Repo[] = []) {
  const candidates = new Map(existing.map(r => [repoId(r.path), r]))
  let first = true
  while (true) {
    const folder = answer(await text({ message: first ? '¿Dónde tenés clonados los repositorios del producto que validás? Podés indicar la carpeta que agrupa front y back.' :
      '¿Querés agregar otra carpeta o repositorio? Dejalo vacío para elegir.',
      placeholder: process.platform === 'win32' ? 'C:/Users/Alan/Desktop/repositorios o \\\\wsl.localhost\\Ubuntu\\home\\alan\\repositorios' : '/home/alan/repositorios',
      defaultValue: '' }))
    if (!folder.trim()) break
    let found
    try { found = await discoverRepos(repoFolder(root, folder)) }
    catch (err) { console.log((err as Error).message); continue }
    if (!found.length) console.log('No encontramos clones en esa carpeta ni en sus subcarpetas. Probá con otra ruta o dejala vacía para seguir.')
    for (const repo of found) if (!candidates.has(repoId(repo.path))) candidates.set(repoId(repo.path), repo)
    first = false
  }
  if (!candidates.size) return []
  const byId = new Map([...candidates.values()].map(r => [r.id, r]))
  const ids = answer(await multiselect({ message: '¿Qué repositorios del producto querés consultar?', required: false,
    initialValues: existing.map(r => r.id), options: [...candidates.values()].map(r => ({ value: r.id, label: basename(r.path), hint: r.path })) }))
  if (!ids.length) return []
  const common = await askBranches(existing[0]?.branches)
  const exceptions = answer(await multiselect({ message: '¿Qué repositorios usan otras ramas?', required: false,
    initialValues: ids.filter(id => {
      const saved = byId.get(id)!.branches
      return saved.length > 0 && saved.join('\n') !== common.join('\n')
    }),
    options: ids.map(id => ({ value: id, label: byId.get(id)!.path })) }))
  const selected: Repo[] = []
  for (const id of ids) {
    const repo = byId.get(id)!
    const branches = exceptions.includes(id) ? await askBranches(repo.branches.length ? repo.branches : common) : common
    selected.push({ ...repo, branches })
  }
  console.log(summarizeRepos(await repoReport(selected)))
  return selected
}

export async function reposCommand(args: string[], root = process.cwd()) {
  if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
  const current = await readRepos(root)
  if (!args.length) return JSON.stringify(await repoReport(current), null, 2)
  if (args.length !== 1 || args[0] !== 'configure') throw new Error('Usá nexo repos o nexo repos configure.')
  const selected = await chooseRepos(root, current)
  await writePrivate(root, 'repos', selected)
  return 'Guardamos la selección de repositorios del producto.'
}
