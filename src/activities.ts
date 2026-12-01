import { enabledUtilities, utilities, utilityId } from './utilities.js'
import { readdir } from 'node:fs/promises'
import { parse } from 'yaml'
import { localFile, type Host } from './native.js'
import { readProject } from './project.js'

export const catalogPath = '.nexo/activities.yaml'
export const catalogUrl = new URL('../resources/activities.yaml', import.meta.url)
interface Recommendation { model: string; effort: string; fallback: 'host' }
export interface Activity { id: string; name: string; modes: string[]; profile: string; skill?: string; reason: string; requiresUtility?: string }
export interface Catalog {
  version: number; date: string; status: string; sources: string[]
  profiles: Record<string, Record<Host, Recommendation>>
  activities: Activity[]
}

export async function parseCatalog(data: string): Promise<Catalog> {
  const c = parse(data)
  const invalid = () => { throw new Error('Revisá el esquema y las referencias de activities.yaml.') }
  if (!c || !Number.isInteger(c.version) || c.version < 1 || !/^\d{4}-\d\d-\d\d$/.test(c.date) ||
      !['provisional', 'evaluated'].includes(c.status) || !Array.isArray(c.sources) || !c.sources.length ||
      !c.sources.every((s: unknown) => typeof s === 'string' && s.startsWith('https://')) ||
      !c.profiles || !Array.isArray(c.activities) || !c.activities.length) invalid()
  const skills = await readdir(new URL('../skills/', import.meta.url))
  const ids = new Set()
  for (const profile of Object.values(c.profiles) as Catalog['profiles'][string][]) {
    for (const host of ['codex', 'claude'] as const) {
      const r = profile?.[host]
      if (!r || typeof r.model !== 'string' || !/^[\w.-]+$/.test(r.model) || r.fallback !== 'host' ||
          !(host === 'codex' ? ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] : ['low', 'medium', 'high', 'xhigh', 'max']).includes(r.effort)) invalid()
    }
  }
  for (const a of c.activities) {
    if (!a || typeof a.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(a.id) || ids.has(a.id) ||
        ![a.name, a.reason].every(v => typeof v === 'string' && v.trim()) ||
        !Array.isArray(a.modes) || !a.modes.length || !a.modes.every((m: string) => ['libre', 'seed', 'adopt'].includes(m))) invalid()
    if (a.profile === 'deterministic' ? a.skill !== undefined : !Object.hasOwn(c.profiles, a.profile) || !skills.includes(a.skill)) invalid()
    if (c.version >= 5 && (!Array.isArray(a.inputs) || !a.inputs.length || !Array.isArray(a.outputs) || !a.outputs.length ||
        !Array.isArray(a.dependencies) || ![...a.inputs,...a.outputs,a.next,a.access].every(v => typeof v === 'string' && v.trim()) ||
        !a.dependencies.every((id: string) => id !== a.id && c.activities.some((other: Activity) => other.id === id)))) invalid()
    if (a.requiresUtility !== undefined && !utilityId(a.requiresUtility)) invalid()
    ids.add(a.id)
  }
  return c
}

export async function activitiesCommand(id?: string, root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  const data = await localFile(root, catalogPath)
  if (!data) throw new Error('Ejecutá nexo update para instalar el catálogo de actividades.')
  const c = await parseCatalog(data.toString())
  const enabled: readonly string[] = await enabledUtilities(root)
  const activities = c.activities.filter(a => !a.requiresUtility || enabled.includes(a.requiresUtility)).filter(a => a.modes.includes(project.config.mode) && (!id || a.id === id)).map(a => {
    const policy = c.profiles[a.profile]
    if (!policy && a.id !== 'read-story') return a
    if (!policy) return { ...a, sources: ['local', ...['jira', 'azure'].filter(p => project.config.integrations?.[p])] }
    const recommended = Object.fromEntries(project.config.assistants.map((host: Host) => [host, policy[host]]))
    return { ...a, recommended, effective: 'Verificá modelo y esfuerzo en el host. Si el perfil no está disponible, informalo antes de usar la configuración del host.' }
  })
  if (!activities.length) throw new Error('Esa actividad no está disponible en este modo.')
  const onDemand = Object.entries(utilities).filter(([name]) => !enabled.includes(name))
    .map(([id,u]) => ({ id, purpose:u.purpose, capability:u.capability }))
  return JSON.stringify({ onDemand, version: c.version, date: c.date, status: c.status, sources: c.sources, activities }, null, 2)
}
