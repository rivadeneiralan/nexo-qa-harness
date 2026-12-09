import { isRecord } from './json-input.js'
import { readdir } from 'node:fs/promises'
import { parse } from 'yaml'
import { utilityId } from './utility-catalog.js'
import type { Host } from './hosts.js'

export const catalogPath = '.nexo/activities.yaml'
export const catalogUrl = new URL('../resources/activities.yaml', import.meta.url)
interface Recommendation { model: string; effort: string; fallback: 'host' }
interface DelegationRule { trigger: string; maxParallel?: number }
export interface Activity { delegation?: DelegationRule; id: string; name: string; modes: string[]; profile: string; skill?: string; reason: string; requiresUtility?: string }
export interface Catalog {
  version: number; date: string; status: string; sources: string[]
  profiles: Record<string, Record<Host, Recommendation>>
  activities: Activity[]
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function validProfile(value: unknown): value is Catalog['profiles'][string] {
  if (!isRecord(value)) return false
  return (['codex', 'claude'] as const).every(host => {
    const rule = value[host]
    return isRecord(rule) && hasText(rule.model) && /^[\w.-]+$/.test(rule.model) && rule.fallback === 'host' &&
      hasText(rule.effort) && (['low', 'medium', 'high', 'xhigh', 'max'].includes(rule.effort) || host === 'codex' && rule.effort === 'ultra')
  })
}

// Verifica referencias cruzadas antes de usar un catálogo instalado o el del paquete.
function validCatalog(c: unknown, skills: string[]): c is Catalog {
  if (!isRecord(c) || typeof c.version !== 'number' || !Number.isInteger(c.version) || c.version < 1 ||
      !hasText(c.date) || !/^\d{4}-\d\d-\d\d$/.test(c.date) || !hasText(c.status) || !['provisional','evaluated'].includes(c.status) ||
      !Array.isArray(c.sources) || !c.sources.length || !c.sources.every(s => hasText(s) && s.startsWith('https://')) ||
      !isRecord(c.profiles) || !Object.values(c.profiles).every(validProfile) || !Array.isArray(c.activities) || !c.activities.length) return false
  const ids = new Set<string>()
  const { activities, profiles, version } = c
  for (const a of activities) {
    if (!isRecord(a) || !hasText(a.id) || !/^[a-z][a-z0-9-]*$/.test(a.id) || ids.has(a.id) ||
        !hasText(a.name) || !hasText(a.reason) || !hasText(a.profile) ||
        !Array.isArray(a.modes) || !a.modes.length || !a.modes.every(m => ['libre','seed','adopt'].includes(m))) return false
    if (a.delegation !== undefined) {
      const rule = a.delegation
      if (!isRecord(rule) || !hasText(rule.trigger) ||
          (rule.maxParallel !== undefined && !(rule.maxParallel === 1 || rule.maxParallel === 2 || rule.maxParallel === 3))) return false
    }
    if (a.profile === 'deterministic' ? a.skill !== undefined : !Object.hasOwn(profiles, a.profile) || !hasText(a.skill) || !skills.includes(a.skill)) return false
    if (version >= 5 && (!Array.isArray(a.inputs) || !a.inputs.length || !Array.isArray(a.outputs) || !a.outputs.length ||
        !Array.isArray(a.dependencies) || ![...a.inputs, ...a.outputs, a.next, a.access].every(hasText) ||
        !a.dependencies.every(id => hasText(id) && id !== a.id && activities.some(other => isRecord(other) && other.id === id)))) return false
    if (a.requiresUtility !== undefined && (!hasText(a.requiresUtility) || !utilityId(a.requiresUtility))) return false
    ids.add(a.id)
  }
  return true
}

// Contrasta el YAML con las skills que realmente distribuye esta instalación.
export async function parseCatalog(data: string): Promise<Catalog> {
  const catalog: unknown = parse(data)
  const skills = await readdir(new URL('../skills/', import.meta.url))
  if (!validCatalog(catalog, skills)) throw new Error('Revisá el esquema y las referencias de activities.yaml.')
  return catalog
}
