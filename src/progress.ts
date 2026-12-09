import { sanitized } from './environment.js'
import { applyPlan } from './install.js'
import { localFile } from './local-files.js'

export const kinds = ['actividad', 'decisión', 'pregunta', 'bloqueo', 'asociación', 'criterio', 'aprendizaje'] as const
type Kind = typeof kinds[number]
interface Entry { id: string; kind: Kind; state: string; detail: string; source: string; next: string; revision: string }
export const states: Record<Kind, string[]> = {
  actividad: ['pendiente', 'en curso', 'completa', 'pausada'], decisión: ['confirmada'], pregunta: ['abierta', 'resuelta'],
  bloqueo: ['abierto', 'resuelto'], asociación: ['candidata', 'confirmada'], criterio: ['pendiente', 'confirmado'],
  aprendizaje: ['propuesta', 'corregida', 'rechazada', 'postergada', 'aprobada']
}

export function isOpen(entry: Entry) {
  return ['abierta', 'abierto', 'pendiente', 'pausada', 'en curso', 'candidata'].includes(entry.state)
}

// Conserva decisiones y bloqueos por revisión para poder retomar la historia.
export async function progress(root: string, directory: string, revision: string, input?: Record<string, unknown>) {
  const path = directory + 'progreso.json'
  const raw = await localFile(root, path)
  const events: Entry[] = raw ? JSON.parse(raw.toString()) : []
  if (input) {
    const { id, kind, state, detail, source, next } = await sanitized(root, input)
    if (input.revision !== revision || typeof id !== 'string' || !/^[\w.-]{1,80}$/.test(id) ||
      !kinds.includes(kind as Kind) || !states[kind as Kind].includes(String(state)) ||
      ![detail, source, next].every(s => typeof s === 'string' && s.trim() && s.length <= 800))
      throw new Error('Revisá revision, id, kind, state, detail, source y next del avance.')
    const entry = { id, kind, state, detail, source, next, revision } as Entry
    const prior = [...events].reverse().find(e => e.id === id)
    if (prior && prior.kind !== kind) throw new Error('Ese ID pertenece a otro tipo de avance.')
    if (JSON.stringify(prior) !== JSON.stringify(entry)) {
      events.push(entry)
      await applyPlan(root, new Map([[path, JSON.stringify(events, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
    }
  }
  const latest = new Map(events.map(e => [e.id, e]))
  const current = [...latest.values()].filter(e => e.revision === revision)
  const open = current.filter(isOpen)
  return {
    path, current, review: [...latest.values()].filter(e => e.revision !== revision).map(e => e.id),
    next: open.at(-1)?.next ?? current.at(-1)?.next ?? 'Revisá los criterios de la historia.'
  }
}
