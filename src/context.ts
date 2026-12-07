import type { Check } from './checks.js'
import { cacheName, changedSources, refreshInventory } from './capabilities.js'
import { readRepos, verifyRepo } from './repos.js'
import { digest, localFile } from './local-files.js'
import { loadInventory } from './repo-inventory.js'
import { associations, readMap, validationOrder } from './component-map.js'
import { writePrivate } from './private.js'

export const projectNotes = ['.nexo/context/project.md', '.nexo/context/testing.md']

async function noteHashes(root: string) {
  const notes = await Promise.all(projectNotes.map(name => localFile(root, name)))
  if (notes.some(note => !note || !note.toString().trim() || /Documentá alcance, fuentes|pendientes de verificar\.|Revisá historias, diseñá casos/.test(note.toString()))) return
  return notes.map(note => digest(note!))
}

// Contrasta las notas de contexto con su última confirmación local.
export async function contextCheck(root: string): Promise<Check> {
  const hashes = await noteHashes(root)
  const record = await localFile(root, '.nexo/local/discovery.json')
  if (hashes && record) {
    try {
      if (JSON.stringify(hashes) === JSON.stringify(JSON.parse(record.toString()).notes)) return { id: 'context.review', status: 'ok', message: 'Contexto confirmado.' }
      return { id: 'context.review', status: 'warn', message: 'El contexto relevado tiene notas modificadas.', action: 'Revisá esas fuentes al retomar la auditoría.' }
    } catch { return { id: 'context.review', status: 'warn', message: 'El registro de discovery es inválido.', action: 'Confirmá nuevamente los documentos de contexto.' } }
  }
  return { id: 'context.review', status: 'not-checked', message: 'Contexto pendiente. Se completa al iniciar la primera auditoría.' }
}

// Conserva el diagnóstico breve utilizado por los comandos de contexto.
export async function contextStatus(root: string) {
  const check = await contextCheck(root)
  return [check.message, check.action].filter(Boolean).join(' ')
}

interface Review { notes: string[]; versions?: Record<string, Record<string, string>> }

async function relatedRepos(root: string, key?: string) {
  if (!key) return new Set<string>()
  const raw = await localFile(root, '.nexo/stories/' + key + '/progreso.json')
  const entries: { kind: string; id: string }[] = JSON.parse(raw?.toString() ?? '[]')
  return new Set(entries.filter(e => e.kind === 'asociación' && /^git-[a-f0-9]{64}$/.test(e.id)).map(e => e.id.slice(4)))
}

async function sourceVersions(root: string, selected: Set<string>) {
  const versions: Record<string, Record<string, string>> = { qa: (await refreshInventory(root)).versions }
  const unavailable: string[] = []
  if (!selected.size) return { versions, unavailable }
  for (const repo of await readRepos(root)) {
    if (!selected.has(repo.id) || !await localFile(root, '.nexo/local/' + cacheName(repo.id) + '.json')) continue
    try {
      await verifyRepo(repo)
      versions[repo.id] = (await refreshInventory(root, repo.path, repo.id)).versions
    } catch { unavailable.push(repo.id) }
  }
  return { versions, unavailable }
}

// Identifica qué fuentes requieren relevamiento al iniciar o retomar una historia.
export async function auditDiscovery(root: string, key?: string) {
  const { versions, unavailable } = await sourceVersions(root, await relatedRepos(root, key))
  const record = await localFile(root, '.nexo/local/discovery.json')
  const previous: Review | undefined = record && JSON.parse(record.toString())
  const changed: { scope: string; path: string }[] = []
  if (previous) {
    for (const [index, path] of projectNotes.entries()) {
      const note = await localFile(root, path)
      if (!note || digest(note) !== previous.notes[index]) changed.push({ scope: 'qa', path })
    }
    for (const [scope, files] of Object.entries(versions)) {
      const old = previous.versions?.[scope] ?? {}
      for (const path of changedSources(old, files)) changed.push({ scope, path })
    }
  }
  const inventory = await loadInventory(root)
  let product
  if (inventory) {
    const active = inventory.clones.filter(clone => !clone.excluded && !clone.absent)
    const { map, bindings } = await readMap(root)
    const links = associations(map, active, bindings)
    const components = new Map(links.map(link => [link.repo, map.components.find(item => item.id === link.component)]))
    product = {
      available: active.length,
      pendingOrder: active.filter(clone => !validationOrder(clone, map, components.get(clone.id)).length).map(clone => clone.id),
      pendingMap: active.filter(clone => !components.has(clone.id)).map(clone => clone.id),
      pendingBindings: links.filter(link => !link.repo).map(link => link.component),
    }
  }
  return { product, status: !previous ? 'inicial' : changed.length ? 'revisión parcial' : 'vigente',
    changed, unavailable, inventory: '.nexo/local/capabilities.json' }
}

// Registra la versión de las fuentes que el QA ya revisó.
export async function confirmContext(root: string, selected: string[] = []) {
  const notes = await noteHashes(root)
  if (!notes) throw new Error('Completá el contexto de proyecto y testing con las convenciones que verificaste.')
  const old = await localFile(root, '.nexo/local/discovery.json')
  const { versions } = await sourceVersions(root, new Set(selected))
  if (selected.some(id => !Object.hasOwn(versions, id))) throw new Error('Verificá el inventario del repositorio con nexo capabilities repo ID antes de confirmarlo.')
  const previous: Review | undefined = old && JSON.parse(old.toString())
  await writePrivate(root, 'discovery', { notes, versions: { ...previous?.versions, ...versions } }, old ?? null)
  return 'Guardamos la revisión del contexto confirmado.'
}
