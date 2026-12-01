import { configureInventory, loadInventory, inventoryReport, wizardInventory } from './repo-inventory.js'
import { applyPlan, statIfPresent, type Files } from './install.js'
import { confirm } from '@clack/prompts'
import { spawnSync } from 'node:child_process'
import { readdir, realpath } from 'node:fs/promises'
import { wslShare, repoFolder } from './wsl.js'
import { dirname, isAbsolute, join } from 'node:path'
import { answer } from './ui.js'
import { digest, localFile } from './native.js'
import { readProject } from './project.js'
import { privateDir } from './private.js'

export interface Repo { locationId?: string; id: string; path: string; branches: string[] }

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

export async function realFolder(path: string) {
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
  if (!isAbsolute(repo.path) || !matchesRepo(await realFolder(repo.path), repo.locationId ?? repo.id) || !await statIfPresent(join(repo.path, '.git'))) throw new Error(invalid)
  const top = gitRead(repo.path, ['rev-parse', '--show-toplevel'])
  const share = process.platform === 'win32' && wslShare(repo.path)
  if (share ? share.path !== top : !matchesRepo(await realpath(top), repo.locationId ?? repo.id)) throw new Error(invalid)
}

export async function discoverRepos(folder: string, warn = (message: string) => console.log(message)) {
  const root = await realFolder(folder).catch(() => { throw new Error(wslShare(folder) ? 'No pudimos abrir la carpeta de WSL. Revisá el nombre con wsl -l -q y probá abrir la ruta en el Explorador.' : 'No pudimos abrir la carpeta indicada. Revisá la ruta y el acceso.') })
  if (dirname(root) === root) throw new Error('Elegí la carpeta que agrupa tus repositorios dentro de la unidad.')
  const paths = [root]
  const repos: Repo[] = []
  while (paths.length) {
    const path = paths.pop()!
    try {
      const entries = await readdir(path, { withFileTypes: true })
      const marker = entries.find(entry => entry.name === '.git')
      if (marker) {
        const repo = { path, id: repoId(path), branches: [] }
        try {
          await verifyRepo(repo)
          repos.push(repo)
          if (path !== root) continue
        } catch (err) {
          const empty = marker.isDirectory() && await readdir(join(path, '.git')).then(items => !items.length).catch(() => false)
          warn(join(path, '.git') + (empty
            ? ' está vacío y no es un repositorio. Seguimos buscando clones en sus subcarpetas.'
            : ' no identifica un clon válido o accesible. Seguimos buscando en sus subcarpetas. ' + (err as Error).message))
        }
      }
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.isSymbolicLink() && !['.git', 'node_modules', '.venv'].includes(entry.name))
          paths.push(join(path, entry.name))
      }
    } catch (err) {
      if (path === root) throw err
      warn('No pudimos consultar ' + path + '. ' + (err as Error).message)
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
  const inventory = await loadInventory(root)
  return inventory ? inventory.clones.filter(c => !c.excluded && !c.absent) : readLegacyRepos(root)
}

export async function readLegacyRepos(root: string): Promise<Repo[]> {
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

export async function reposCommand(args: string[], root = process.cwd()) {
  if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args[0] === 'fetch') return (await import('./fetch-refs.js')).fetchCommand(root,args.slice(1))
  if (args[0] === 'map') return (await import('./component-map.js')).mapCommand(root,args.slice(1))
  const inventory = await loadInventory(root)
  if (args.join(' ')==='inventory') {
    if (inventory) return JSON.stringify(inventoryReport(inventory),null,2)
    return JSON.stringify({legacy:await readLegacyRepos(root), next:'Confirmá el inventario con nexo repos configure.'},null,2)
  }
  if (!args.length) {
    if (!inventory) return JSON.stringify(await repoReport(await readLegacyRepos(root)),null,2)
    if (process.stdout.isTTY) return JSON.stringify(inventoryReport(inventory),null,2)
    for (const message of inventory.warnings) console.error(message)
    return JSON.stringify(inventory.clones.filter(c=>!c.absent && !c.excluded).map(c=>({
      id:c.id,path:c.path,branches:c.branches.map(name=>{
        const matches=c.refs.filter(r=>r===name || r==='refs/heads/'+name || r.startsWith('refs/remotes/') && (r.slice(13)===name || r.split('/').slice(3).join('/')===name))
        if (!matches.length || new Set(matches.map(r=>c.commits?.[r])).size!==1) return {name,error:'Referencia ausente o ambigua.'}
        return {name,ref:matches[0],commit:c.commits?.[matches[0]]}
      })
    })),null,2)
  }
  if (args.join(' ') !== 'configure') return configureInventory(root,args)
  const files: Files = new Map(), originals: Files = new Map()
  await wizardInventory(root,files,originals)
  if (files.size && answer(await confirm({message:'¿Querés guardar el inventario?',initialValue:false}))) await applyPlan(root,files,originals)
  return 'Terminó la configuración del inventario.'
}
