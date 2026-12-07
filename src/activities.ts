import { enabledUtilities, utilities } from './utilities.js'
import { localFile } from './local-files.js'
import type { Host } from './hosts.js'
import { readProject } from './project.js'
import { catalogPath, parseCatalog } from './activity-catalog.js'
export * from './activity-catalog.js'

// Resuelve las actividades disponibles según modo, hosts y utilidades habilitadas.
export async function projectActivities(id?: string, root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  const data = await localFile(root, catalogPath)
  if (!data) throw new Error('Ejecutá nexo update para instalar el catálogo de actividades.')
  const c = await parseCatalog(data.toString())
  const enabled: readonly string[] = await enabledUtilities(root)
  const activities = c.activities.filter(a => !a.requiresUtility || enabled.includes(a.requiresUtility)).filter(a => a.modes.includes(project.config.mode) && (!id || a.id === id)).map(a => {
    const policy = c.profiles[a.profile]
    if (!policy && a.id !== 'read-story') return a
    if (!policy) return { ...a, sources: ['local', ...(['jira', 'azure'] as const).filter(p => project.config.integrations?.[p])] }
    const recommended = Object.fromEntries(project.config.assistants.map((host: Host) => [host, policy[host]]))
    return { ...a, recommended, effective: 'Verificá modelo y esfuerzo en el host. Si el perfil no está disponible, informalo antes de usar la configuración del host.' }
  })
  if (!activities.length) throw new Error('Esa actividad no está disponible en este modo.')
  const onDemand = Object.entries(utilities).filter(([name]) => !enabled.includes(name))
    .map(([id,u]) => ({ id, purpose:u.purpose, capability:u.capability }))
  return { onDemand, version: c.version, date: c.date, status: c.status, sources: c.sources, activities }
}

// Entrega el catálogo efectivo en el formato público de la CLI.
export async function activitiesCommand(id?: string, root = process.cwd()) {
  return JSON.stringify(await projectActivities(id, root), null, 2)
}
