import { join } from 'node:path'
import { gitRead, verifyRepo } from './git-repo.js'
import { localFile, digest } from './local-files.js'
import { applyPlan, pathParts, statIfPresent, type Files } from './install.js'
import { privatePlan } from './private.js'
import { objectFields, strings, remoteIdentity, loadInventory, type Clone } from './repo-inventory.js'
import { readInput } from './json-input.js'

interface Component { id: string; identity?: string; role: string; sources: string[]; labels: string[]; order?: string[] }
interface Relation { from: string; to: string; source: string }
interface ComponentMap { components: Component[]; relations: Relation[]; order: string[]; advance: 'confirmar cambios, despliegue y permiso del QA' }
const shared = '.nexo/context/components.json'
const personal = '.nexo/local/components.json'
const bindingsFile = '.nexo/local/component-bindings.json'
const empty = (): ComponentMap => ({ components: [], relations: [], order: [], advance: 'confirmar cambios, despliegue y permiso del QA' })
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/

function identifier(value: unknown) {
  if (typeof value !== 'string' || !idPattern.test(value) || Object.hasOwn(Object.prototype, value)) throw new Error('Indicá un identificador de componente válido.')
  return value
}
function source(value: unknown) {
  if (typeof value !== 'string' || value.length > 240 || !/^[\w./-]+$/.test(value) ||
    /(?:^|\/)(?:\.|~|[Uu]sers\/|home\/|secrets?(?:[./]|$)|credentials?(?:[./]|$))/i.test(value)) throw new Error('Indicá una fuente relativa del componente sin datos privados.')
  pathParts(value)
  return value
}
function stages(value: unknown) {
  const refs = strings(value)
  if (refs.length > 2 || refs.some(r => !/^refs\/remotes\/[\w.-]+\/[\w/-][\w./-]*$/.test(r) || /\/\/|\.\.|\/\.|\.lock(?:\/|$)|\/HEAD$|[/.]$/.test(r)))
    throw new Error('Indicá referencias completas de seguimiento remoto.')
  return refs
}
function component(value: unknown): Component {
  objectFields(value, ['id', 'role', 'identity', 'sources', 'labels', 'order'])
  const id = identifier(value.id)
  const roles = ['frontend', 'bff', 'backend', 'servicio', 'configuración', 'microfrontend', 'biblioteca', 'otro']
  if (typeof value.role !== 'string' || !roles.includes(value.role)) throw new Error('Revisá el rol propuesto.')
  const identity = value.identity
  if (identity !== undefined && (typeof identity !== 'string' || remoteIdentity('https://' + identity) !== identity || /@/.test(identity)))
    throw new Error('Usá una identidad normalizada de host y namespace.')
  const sources = strings(value.sources).map(source)
  if (!sources.length) throw new Error('Indicá la evidencia del rol.')
  return { id, role: value.role, identity, sources, labels: strings(value.labels ?? []).map(identifier), order: value.order === undefined ? undefined : stages(value.order) }
}
function mergeMap(current: ComponentMap, input: Record<string, unknown>): ComponentMap {
  const components = new Map(current.components.map(c => [c.id, c]))
  const relations = new Map(current.relations.map(r => [r.from + '/' + r.to, r]))
  if (!Array.isArray(input.components ?? []) || !Array.isArray(input.relations ?? [])) throw new Error('Revisá la lista de componentes y relaciones.')
  const seen = new Set<string>()
  for (const item of (input.components ?? []) as unknown[]) {
    const c = component(item)
    if (seen.has(c.id)) throw new Error('Componente duplicado.')
    seen.add(c.id); components.set(c.id, c)
  }
  const identities = [...components.values()].map(c => c.identity).filter(Boolean)
  if (new Set(identities).size !== identities.length) throw new Error('La identidad remota ya tiene un componente.')
  seen.clear()
  for (const item of (input.relations ?? []) as unknown[]) {
    objectFields(item, ['from', 'to', 'source'])
    const from = identifier(item.from), to = identifier(item.to), key = from + '/' + to
    if (from === to || !components.has(from) || !components.has(to) || seen.has(key)) throw new Error('Revisá los componentes de la relación.')
    seen.add(key); relations.set(key, { from, to, source: source(item.source) })
  }
  return { ...current, components: [...components.values()], relations: [...relations.values()], order: input.order === undefined ? current.order : stages(input.order) }
}

// Recupera el mapa compartible junto con sus asociaciones privadas.
export async function readMap(root: string) {
  const sharedRaw = await localFile(root, shared)
  const raw = sharedRaw ?? await localFile(root, personal)
  let map = empty()
  if (raw) {
    const value = JSON.parse(raw.toString())
    objectFields(value, ['components', 'relations', 'order', 'advance'])
    map = mergeMap(map, value)
  }
  const bindingRaw = await localFile(root, bindingsFile)
  const bindings: Record<string, string> = JSON.parse(bindingRaw?.toString() ?? '{}')
  return { map, shared: !!sharedRaw, raw, bindings, bindingRaw }
}

// Distingue clones identificados de copias que requieren una decisión local.
export function associations(map: ComponentMap, clones: Clone[], bindings: Record<string, string>) {
  return map.components.map(component => {
    const active = clones.filter(c => !c.absent && !c.excluded)
    const matching = active.filter(c => component.identity && c.remotes.some(r => r.identity === component.identity))
    const choice = bindings[component.id]
    const single = matching.length === 1 ? matching[0] : undefined
    const uniqueRemote = single?.remotes.every(r => r.identity === component.identity)
    const chosen = choice ? active.find(c => c.id === choice && (!component.identity || !c.remotes.some(r => r.identity) || matching.includes(c))) :
      uniqueRemote ? single : undefined
    return {
      component: component.id, repo: chosen?.id, candidates: matching.map(c => c.id),
      status: chosen ? 'asociado' : matching.length ? 'confirmá la copia y la identidad vigentes' : 'indicá el clon de ' + component.id
    }
  })
}

// Elige el orden confirmado para el componente y contempla excepciones del clon.
export function validationOrder(clone: Clone, map: ComponentMap, component?: Component) {
  if (clone.localOrder) return clone.localOrder
  const configured = component?.order ?? map.order
  if (!configured.length) return clone.branches.map(name => {
    if (name.startsWith('refs/remotes/')) return name
    const matches = clone.refs.filter(ref => ref.startsWith('refs/remotes/') && (ref.slice(13) === name || ref.split('/').slice(3).join('/') === name))
    return matches.length === 1 ? matches[0] : name
  })
  const names = clone.remotes.filter(r => r.identity && r.identity === component?.identity).map(r => r.name)
  return configured.map(ref => {
    const [, , remote, ...branch] = ref.split('/')
    const alias = names.includes(remote) || names.length !== 1 ? remote : names[0]
    return ['refs', 'remotes', alias, ...branch].join('/')
  })
}

type SourceIndex = Record<string, Record<string, string>>
const sourceFile = '.nexo/local/component-sources.json'

async function sourceSignals(clone: Clone, map: ComponentMap, component: Component) {
  await verifyRepo(clone)
  const paths = [...new Set([...component.sources, ...map.relations.filter(r => r.from === component.id).map(r => r.source)])].sort()
  const stage = validationOrder(clone, map, component)[0]
  const ref = stage?.startsWith('refs/remotes/') ? stage : 'HEAD'
  const objects = new Map<string, string>()
  try {
    const tree = gitRead(clone.path, ['ls-tree', '-z', ref, '--', ...paths])
    for (const row of tree.split('\0').filter(Boolean)) {
      const [info, path] = row.split('\t')
      objects.set(path, info)
    }
  } catch { /* Una referencia ausente queda pendiente de contrastar. */ }
  const result: Record<string, string> = {}
  for (const path of paths) {
    let dir = clone.path, stamp = 'ausente'
    for (const part of pathParts(path)) {
      dir = join(dir, part)
      const stat = await statIfPresent(dir)
      if (!stat || stat.isSymbolicLink()) break
      if (stat.isFile()) { stamp = stat.size + '/' + stat.mtimeMs; break }
    }
    result[path] = (objects.get(path) ?? 'sin referencia') + ' / ' + stamp
  }
  return result
}

// Compara las fuentes del componente con la última revisión registrada.
export async function sourceReview(root: string, clone: Clone, map: ComponentMap, component: Component) {
  const raw = await localFile(root, sourceFile)
  const previous: SourceIndex = JSON.parse(raw?.toString() ?? '{}')
  const current = await sourceSignals(clone, map, component)
  const before = previous[clone.id]
  const changed = before ? Object.keys(current).filter(path => before[path] !== current[path]) : []
  const missing = Object.keys(current).filter(path => current[path] === 'sin referencia / ausente')
  return {
    status: !before ? 'sin comparación local' : changed.length || missing.length ? 'revisar fuentes' : 'vigente', changed, missing,
    relations: map.relations.filter(r => r.from === component.id && changed.includes(r.source))
  }
}

// Valida el mapa propuesto antes de aplicar una confirmación vigente.
export async function mapCommand(root: string, args: string[], proposal?: unknown) {
  const current = await readMap(root)
  const inventory = await loadInventory(root)
  const clones = inventory?.clones ?? []
  if (!args.length) return JSON.stringify({ map: current.map, shared: current.shared, associations: associations(current.map, clones, current.bindings) }, null, 2)
  if (args[0] !== '--stdin' || !(args.length === 1 || args.length === 3 && args[1] === '--apply')) throw new Error('Usá nexo repos map --stdin [--apply CONFIRMACIÓN].')
  const input = proposal ?? await readInput()
  objectFields(input, ['components', 'relations', 'order', 'bindings', 'share', 'review'])
  if (input.share !== undefined && typeof input.share !== 'boolean') throw new Error('Confirmá si el mapa se puede compartir.')
  const map = mergeMap(current.map, input)
  const bindings = { ...current.bindings }
  const assigning = input.bindings ?? {}
  objectFields(assigning, map.components.map(c => c.id))
  for (const [id, repo] of Object.entries(assigning)) {
    if (typeof repo !== 'string' || !clones.some(c => c.id === repo && !c.absent && !c.excluded)) throw new Error('Elegí un clon disponible del inventario.')
    bindings[id] = repo
  }
  const links = associations(map, clones, bindings)
  if (links.some(a => Object.hasOwn(assigning, a.component) && !a.repo)) throw new Error('El remoto del clon difiere del componente.')
  const selected = links.flatMap(a => a.repo ? [a.repo] : [])
  if (new Set(selected).size !== selected.length) throw new Error('Una copia no puede representar dos componentes diferentes.')
  for (const a of links) {
    if (!a.repo) continue
    const c = clones.find(c => c.id === a.repo)!
    const item = map.components.find(c => c.id === a.component)!
    if ((input.order !== undefined || input.components !== undefined && item.order) && validationOrder(c, map, item).some(ref => !c.refs.includes(ref)))
      throw new Error('Revisá el orden o la excepción de ramas de ' + item.id + '.')
  }
  const share = input.share === true || current.shared
  const changed = JSON.stringify(map) !== JSON.stringify(current.map)
  if (current.shared && changed && input.share !== true) throw new Error('Confirmá share para actualizar el mapa compartible.')
  const reviewed = new Set(strings(input.review ?? []))
  if ([...reviewed].some(id => !map.components.some(c => c.id === id))) throw new Error('Elegí componentes conocidos para revisar.')
  for (const c of (input.components ?? []) as Component[]) reviewed.add(c.id)
  for (const r of (input.relations ?? []) as Relation[]) reviewed.add(r.from)
  for (const id of Object.keys(assigning)) reviewed.add(id)
  const sourceRaw = await localFile(root, sourceFile)
  const sourceIndex: SourceIndex = JSON.parse(sourceRaw?.toString() ?? '{}')
  for (const link of links) {
    if (!link.repo || !reviewed.has(link.component)) continue
    const component = map.components.find(c => c.id === link.component)!
    sourceIndex[link.repo] = await sourceSignals(clones.find(c => c.id === link.repo)!, map, component)
  }
  const confirmation = digest(JSON.stringify([root, current.raw?.toString(), current.bindingRaw?.toString(), sourceRaw?.toString(), sourceIndex, inventory, map, bindings, share]))
  const applying = args.length === 3
  if (applying) {
    if (args[2] !== confirmation) throw new Error('Revisá y confirmá el plan vigente del mapa.')
    const files: Files = new Map(), originals: Files = new Map()
    if (changed || share && !current.shared) {
      const path = share ? shared : personal
      files.set(path, JSON.stringify(map, null, 2) + '\n')
      if (current.raw && (!share || current.shared)) originals.set(path, current.raw)
    }
    if (Object.keys(assigning).length) {
      await privatePlan(root, 'component-bindings', bindings, files, originals)
      if (current.bindingRaw) originals.set(bindingsFile, current.bindingRaw); else originals.delete(bindingsFile)
    }
    if (reviewed.size) {
      await privatePlan(root, 'component-sources', sourceIndex, files, originals)
      if (sourceRaw) originals.set(sourceFile, sourceRaw); else originals.delete(sourceFile)
    }
    await applyPlan(root, files, originals)
  }
  return JSON.stringify({ map, share, associations: links, confirmation, status: applying ? 'confirmado' : 'propuesta' }, null, 2)
}
