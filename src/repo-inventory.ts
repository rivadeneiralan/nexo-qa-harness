import { terminalWizard, type Wizard } from './wizard.js'
import { basename, join } from 'node:path'
import { localFile, digest } from './local-files.js'
import { privateDir, privatePlan, setupRecords } from './private.js'
import { applyPlan, statIfPresent, type Files } from './install.js'
import { discoverRepos, gitRead, readLegacyRepos, realFolder, verifyRepo, type Repo } from './git-repo.js'
import { repoFolder, wslShare } from './wsl.js'
import { requireTool } from './checks.js'
import { readInput } from './json-input.js'

export interface Remote { name: string; identity?: string; endpoint: string }
export interface Clone extends Repo {
  refs: string[]; commits?: Record<string, string>; remotes: Remote[]; localOrder?: string[]; technologies: string[]; roleHint?: string; absent?: boolean; excluded?: boolean
}
export interface Inventory {
  roots: string[]; clones: Clone[]; warnings: string[]; order: string[]; exceptions: Record<string, string[]>
}
const key = setupRecords.inventory
export const inventoryFile = privateDir + key + '.json'
// Distingue un inventario ausente de uno que necesita revisión.
export async function loadInventory(root: string): Promise<Inventory | undefined> {
  const raw = await localFile(root, inventoryFile)
  if (!raw) return
  try {
    const data = JSON.parse(raw.toString())
    if (Array.isArray(data.roots) && Array.isArray(data.clones) && Array.isArray(data.warnings)
      && Array.isArray(data.order) && data.exceptions && typeof data.exceptions === 'object'
      && data.clones.every((clone: Clone) => clone && typeof clone.path === 'string' && typeof clone.id === 'string'
        && Array.isArray(clone.branches) && Array.isArray(clone.remotes) && Array.isArray(clone.refs))) return data
  } catch { /* Un inventario ilegible requiere revisión local. */ }
  throw new Error('Revisá el inventario privado de clones en .nexo/local/inventory.json.')
}

// Normaliza identidades remotas compartibles sin incluir datos de acceso.
export function remoteIdentity(address: string) {
  if (/[?#\\\s]/.test(address)) return
  const scp = /^(?:[\w.-]+@)?([\w.-]+):([\w.-]+\/[\w./-]+)$/.exec(address)
  if (scp && !/^[A-Za-z]:/.test(address)) address = 'ssh://' + scp[1] + '/' + scp[2]
  try {
    const url = new URL(address)
    if (!['ssh:', 'https:', 'http:'].includes(url.protocol) || !/^\/[\w.-]+(?:\/[\w.-]+)+\/?$/.test(url.pathname)) return
    if (/(?:^|\/)(?:home|users|~[^/]*)(?:\/|$)/i.test(url.pathname)) return
    // Las rutas de repositorios distinguen mayúsculas; el host no.
    return url.hostname.toLowerCase() + (url.port && !(url.protocol === 'ssh:' && url.port === '22') ? ':' + url.port : '') + url.pathname.replace(/\/$/, '').replace(/\.git$/, '')
  } catch { return }
}

// Conserva una huella local para detectar cambios en el destino del remoto.
export function listRemotes(repo: Repo): Remote[] {
  return gitRead(repo.path, ['remote']).split(/\r?\n/).filter(Boolean).map(name => {
    if (!/^[\w][\w.-]*$/.test(name)) throw new Error('Revisá el nombre del remoto.')
    const address = gitRead(repo.path, ['remote', 'get-url', name])
    let location = address
    if (/^[\w+.-]+:\/\//.test(address) && URL.canParse(address)) {
      const url = new URL(address)
      url.username = ''; url.password = ''; url.search = ''; url.hash = ''
      location = url.href
    }
    return { name, identity: remoteIdentity(address), endpoint: digest(location) }
  })
}
async function inspect(repo: Repo): Promise<Clone> {
  const commits: Record<string, string> = {}
  for (const row of gitRead(repo.path, ['for-each-ref', '--format=%(refname)%09%(objectname)', 'refs/remotes', 'refs/heads']).split(/\r?\n/)) {
    const [ref, sha] = row.split('\t')
    if (sha && !ref.endsWith('/HEAD')) commits[ref] = sha
  }
  const refs = Object.keys(commits)
  const technologies: string[] = []
  for (const [file, label] of [['package.json', 'Node.js'], ['pyproject.toml', 'Python'], ['pom.xml', 'Java'], ['go.mod', 'Go'], ['Cargo.toml', 'Rust']])
    if ((await statIfPresent(join(repo.path, file)))?.isFile()) technologies.push(label)
  const roleHint = /(?:^|[-_.])(bff|frontend|backend|service|config|microfrontend)(?:$|[-_.])/i.exec(basename(repo.path))?.[1]
  return { ...repo, refs, commits, remotes: listRemotes(repo), technologies, roleHint }
}
// Rechaza campos ajenos a la propuesta que se está validando.
export function objectFields(value: unknown, fields: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !fields.includes(k)))
    throw new Error('Revisá los campos de la propuesta.')
}
// Exige valores de texto únicos en una selección recibida.
export function strings(value: unknown): string[] {
  if (!Array.isArray(value) || value.some(v => typeof v !== 'string' || !v.trim()) || new Set(value).size !== value.length)
    throw new Error('Indicá una lista de valores únicos.')
  return value
}
function order(value: unknown, clones: Clone[]) {
  const refs = strings(value)
  if (!refs.length || refs.length > 2 || refs.some(ref => !ref.startsWith('refs/remotes/') || !clones.some(c => c.refs.includes(ref))))
    throw new Error('Indicá una o dos referencias remotas disponibles en el orden de validación.')
  return refs
}

// Reconcilia los clones encontrados con identidades, excepciones y exclusiones previas.
export async function buildInventory(root: string, input: unknown) {
  objectFields(input, ['roots', 'order', 'exceptions', 'exclude', 'include'])
  const old = await loadInventory(root)
  const legacy = old ? [] : await readLegacyRepos(root)
  const roots = new Set(old?.roots ?? [])
  for (const folder of strings(input.roots ?? [])) roots.add(await realFolder(repoFolder(root, folder)))
  const warnings: string[] = []
  const found = new Map<string, Repo>()
  for (const folder of roots) {
    try { for (const repo of await discoverRepos(folder, warning => warnings.push(warning))) found.set(repo.id, repo) }
    catch (error) {
      if (!old?.roots.includes(folder)) throw error
      warnings.push('Raíz inaccesible: ' + folder)
    }
  }
  for (const repo of legacy) found.set(repo.id, repo)
  const clones: Clone[] = []
  for (const repo of found.values()) {
    try { clones.push(await inspect(repo)) }
    catch { warnings.push('Clon inaccesible: ' + repo.path) }
  }
  // Una ruta heredada sigue autorizada individualmente, sin ampliar el alcance a sus vecinos.
  const previous = old?.clones ?? legacy.map(r => ({ ...r, refs: [], remotes: [], technologies: [] } as Clone))
  for (const prior of previous) {
    let current = clones.find(c => c.path === prior.path)
    if (!current && !found.has(prior.locationId ?? prior.id) && await statIfPresent(join(prior.path, '.git'))) {
      try { await verifyRepo(prior); current = await inspect(prior); clones.push(current) } catch { /* Puede haberse movido. */ }
    }
    const same = (c: Clone) => c.remotes.length === 1 && prior.remotes.length === 1 &&
      (c.remotes[0].identity && c.remotes[0].identity === prior.remotes[0].identity || c.remotes[0].endpoint === prior.remotes[0].endpoint)
    if (!current && previous.filter(same).length === 1) {
      const copies = clones.filter(c => same(c) && !previous.some(p => p.path === c.path))
      if (copies.length === 1) { current = copies[0]; current.locationId = current.id; current.id = prior.id }
    }
    if (current) Object.assign(current, { id: prior.id, locationId: current.locationId ?? prior.locationId, branches: prior.branches, excluded: prior.excluded, absent: undefined })
    else clones.push({ ...prior, absent: true })
  }
  const active = clones.filter(c => !c.absent)
  const common = input.order === undefined ? old?.order ?? [] : order(input.order, active)
  const exceptions = { ...old?.exceptions }
  const byId = (id: string) => {
    const c = clones.find(c => c.id === id)
    if (!c) throw new Error('Elegí un ID del inventario.')
    return c
  }
  if (input.exceptions !== undefined) {
    objectFields(input.exceptions, clones.map(c => c.id))
    for (const [id, refs] of Object.entries(input.exceptions)) exceptions[id] = order(refs, [byId(id)])
  }
  const exclude = strings(input.exclude ?? [])
  if (strings(input.include ?? []).some(id => exclude.includes(id))) throw new Error('Un clon no puede incluirse y excluirse en la misma propuesta.')
  for (const id of exclude) byId(id).excluded = true
  for (const id of strings(input.include ?? [])) byId(id).excluded = false
  for (const clone of clones) {
    const configured = exceptions[clone.id] ?? (input.order !== undefined || !clone.branches.length ? common : clone.branches)
    clone.branches = [...configured]
    clone.localOrder = exceptions[clone.id]
  }
  return { roots: [...roots], clones, order: common, exceptions, warnings }
}

// Resume las convenciones de ramas y sus excepciones entre los clones activos.
export function inventoryReport(data: Inventory) {
  const counts = new Map<string, number>()
  const active = data.clones.filter(c => !c.absent && !c.excluded)
  for (const c of active) for (const ref of c.refs.filter(r => r.startsWith('refs/remotes/'))) counts.set(ref, (counts.get(ref) ?? 0) + 1)
  const conventions = [...counts].sort((a, b) => b[1] - a[1]).map(([ref, count]) => ({
    ref, count,
    exceptions: active.filter(c => !c.refs.includes(ref)).map(c => c.id)
  }))
  return { ...data, conventions, known: data.clones.length, active: active.length }
}
// Prepara el inventario privado para guardarlo con el resto del plan.
export async function stageInventory(root: string, data: Inventory, files: Files, originals: Files) {
  await privatePlan(root, key, data, files, originals)
}

// Releva raíces autorizadas y muestra el alcance antes de guardar.
export async function wizardInventory(root: string, files: Files, originals: Files, ui: Wizard = terminalWizard) {
  const roots: string[] = []
  for (; ;) {
    const folder = await ui.text({
      browseFolders: true,
      message: roots.length ? '¿Querés agregar otra carpeta o repositorio? Dejalo vacío para seguir.' :
        '¿Dónde tenés clonados los repositorios del producto que validás? Podés indicar una raíz o dejarla vacía.', required: false, defaultValue: ''
    })
    if (!folder.trim()) break
    try { const path = await realFolder(repoFolder(root, folder)); if (!roots.includes(path)) roots.push(path) }
    catch { ui.note('No pudimos abrir la carpeta. Revisá la ruta.', 'block') }
  }
  if (!roots.length && !await loadInventory(root) && !(await readLegacyRepos(root)).length) return
  if (roots.some(path => process.platform !== 'win32' || !wslShare(path))) await requireTool('git', ui)
  const data = await buildInventory(root, { roots })
  const report = inventoryReport(data)
  ui.note('Clones conocidos: ' + report.known + '.', 'ok')
  if (data.warnings.length) ui.note(data.warnings.join('\n'), 'warn')
  if (data.order.length) ui.note('Orden de validación confirmado: ' + data.order.join(' → '))
  for (const row of report.conventions.slice(0, 5)) {
    const exceptions = data.clones.filter(c => row.exceptions.includes(c.id)).map(c => basename(c.path))
    ui.note(row.ref + ' · ' + row.count + '/' + report.active + (exceptions.length ? ' · Excepciones: ' + exceptions.join(', ') : ''))
  }
  await stageInventory(root, data, files, originals)
}

// Vincula la confirmación con la propuesta y el estado previo del inventario.
export async function configureInventory(root: string, args: string[], proposal?: unknown) {
  const apply = args.indexOf('--apply')
  const base = apply < 0 ? args : args.slice(0, apply)
  if (apply >= 0 && apply !== args.length - 2) throw new Error('Indicá --apply y la confirmación del plan.')
  let input: unknown
  if (base.length === 2 && base[0] === 'add') input = { roots: [base[1]] }
  else if (base.join(' ') === 'configure --stdin') input = proposal ?? await readInput()
  else throw new Error('Usá nexo repos add RAÍZ o configure --stdin. Para guardar repetí la propuesta con --apply CONFIRMACIÓN.')
  const old = await localFile(root, inventoryFile)
  const data = await buildInventory(root, input)
  const confirmation = digest(JSON.stringify([root, old?.toString(), data]))
  if (apply >= 0) {
    if (args[apply + 1] !== confirmation) throw new Error('Cambió la propuesta. Revisá el plan y confirmalo nuevamente.')
    const files: Files = new Map(), originals: Files = new Map()
    await stageInventory(root, data, files, originals)
    if (old) originals.set(inventoryFile, old); else originals.delete(inventoryFile)
    await applyPlan(root, files, originals)
  }
  return JSON.stringify({ ...inventoryReport(data), confirmation, applied: apply >= 0 }, null, 2)
}
