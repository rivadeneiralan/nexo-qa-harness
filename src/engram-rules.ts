import { isDeepStrictEqual } from 'node:util'
import { digest } from './local-files.js'
import type { EngramCall } from './engram-mcp.js'

export interface Fact { id: string; topic: string; text: string; source: string; fingerprint: string }
export interface Rule extends Fact { project: string; version: number; state: 'active' | 'retired' }

// Limita las claves de conocimiento a identificadores admitidos.
export function validTopic(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\d][\p{L}\d ._-]{0,79}$/u.test(value)
}

function token(kind: 'id' | 'topic', value: string) {
  return 'nexo' + kind + digest(kind === 'topic' ? value.toLowerCase() : value)
}
function title(rule: Rule) {
  // La huella permite detectar vistas incompletas y ediciones externas sin leer el historial.
  return [token('id', rule.id), rule.state === 'active' ? token('topic', rule.topic) : 'retired', digest(JSON.stringify(rule))].join(' ')
}

interface Hit { id: number; project: string; scope: string; title: string; preview: string; truncated: boolean; type: string }

async function search(call: EngramCall, project: string, query: string, limit: number) {
  const result = await call('mem_search', { project, scope: 'project', type: 'decision', query, limit, match_mode: 'any', response_format: 'compact' })
  if (result.results === undefined && result.result === 'No memories found for: "' + query + '"') return []
  if (!Array.isArray(result.results) || result.results.length > limit) throw new Error('Respuesta de búsqueda incompleta de Engram.')
  for (const item of result.results) {
    if (!Number.isSafeInteger(item.id) || item.id < 1 || item.project !== project || item.scope !== 'project' ||
        item.type !== 'decision' || typeof item.title !== 'string' || !query.split(' ').some(term => item.title.split(' ').includes(term)))
      throw new Error('La búsqueda de Engram devolvió una colisión de identidad o de ámbito.')
  }
  return result.results as Hit[]
}

async function detail(call: EngramCall, project: string, hit: Hit) {
  let body = hit.preview
  if (hit.truncated) {
    const result = await call('mem_get_observation', { project, id: hit.id })
    const lines = typeof result.result === 'string' ? result.result.split('\n') : []
    if (lines[0] !== '#' + hit.id + ' [decision] ' + hit.title || !lines.includes('Project: ' + project) || !lines.includes('Scope: project'))
      throw new Error('No pudimos verificar la titularidad de la regla.')
    body = lines[1]
  }
  let rule: Rule
  try { rule = JSON.parse(body) } catch { throw new Error('Engram devolvió una regla incompleta. Revisá la observación original.') }
  const fields = ['id', 'topic', 'text', 'source', 'fingerprint', 'project', 'version', 'state']
  if (!rule || Object.keys(rule).some(key => !fields.includes(key)) || rule.project !== project || !validTopic(rule.id) || !validTopic(rule.topic) ||
      typeof rule.text !== 'string' || !rule.text.trim() || rule.text.length > 500 || typeof rule.source !== 'string' ||
      !/^[a-f0-9]{64}$/.test(rule.fingerprint) || !Number.isSafeInteger(rule.version) || rule.version < 1 ||
      !['active', 'retired'].includes(rule.state) || title(rule) !== hit.title)
    throw new Error('La regla cambió o su contenido está incompleto. Revisá su origen antes de continuar.')
  return rule
}

// Recupera la versión de una regla dentro del ámbito de memoria elegido.
export async function findRule(call: EngramCall, project: string, id: string) {
  const hits = await search(call, project, token('id', id), 2)
  if (hits.length > 1) throw new Error('Hay varias reglas con la misma identidad. Revisá la colisión en Engram.')
  if (hits.length) return { observation: hits[0].id, rule: await detail(call, project, hits[0]) }
}

// Conserva el historial de una regla al cambiar su contenido o vigencia.
export async function saveRule(call: EngramCall, project: string, fact: Fact, state: Rule['state'], previous?: Awaited<ReturnType<typeof findRule>>) {
  const rule: Rule = { ...fact, project, version: previous?.rule.version ?? 1, state }
  if (isDeepStrictEqual(rule, previous?.rule)) return rule
  if (previous) rule.version++
  const fields = { title: title(rule), content: JSON.stringify(rule) }
  const result = previous
    ? await call('mem_update', { ...fields, expected_project: project, id: previous.observation })
    : await call('mem_save', { ...fields, project, scope: 'project', type: 'decision', capture_prompt: false })
  if (result.truncation?.truncated !== false) throw new Error('Engram no confirmó la integridad de la escritura. Revisá la observación.')
  const saved = await findRule(call, project, rule.id)
  if (!isDeepStrictEqual(saved?.rule, rule)) throw new Error('La lectura de Engram difiere de la regla aprobada.')
  return rule
}

// Acota la recuperación de antecedentes a los temas de la actividad.
export async function relatedRules(call: EngramCall, project: string, topics: string[]) {
  const terms = new Set(topics.filter(validTopic).map(topic => token('topic', topic)))
  if (!terms.size) return []
  const hits = await search(call, project, [...terms].join(' '), 8)
  const rules: Rule[] = []
  for (const hit of hits) {
    const rule = await detail(call, project, hit)
    if (rule.state !== 'active' || !topics.some(topic => topic.toLowerCase() === rule.topic.toLowerCase()))
      throw new Error('El tema o la vigencia de la regla cambió. Reintentá la consulta.')
    rules.push(rule)
  }
  return rules
}
