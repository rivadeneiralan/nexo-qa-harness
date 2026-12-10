import { formatterPlan } from './formatter.js'
import { requireTool } from './checks.js'
import { migrateKnowledge, migrationPending } from './learnings.js'
import { planInventoryRefresh, refreshInventory } from './capabilities.js'
import { terminalWizard, type Wizard } from './wizard.js'
import { parseDocument } from 'yaml'
import { isDeepStrictEqual } from 'node:util'
import { applyPlan, type Files } from './install.js'
import { type ProjectConfig, configName, manifest, manifestName, readManifest, readProject } from './project.js'
import { digest, localFile } from './local-files.js'
import { hosts, managedPart, type Host } from './hosts.js'
import { nativeFiles, planNative } from './native.js'
import { privacyPlan, privatePlan, setupRecords } from './private.js'
import { wizardInventory } from './repo-inventory.js'
import { readRepos } from './repos.js'
import { chooseIntegrations } from './stories.js'
import { memoryPlan, mergeMemory, prepareWizard } from './memory.js'
import { enabledUtilities, utilities } from './utilities.js'
import { gettingStarted } from './destination.js'

// Al quitar un host, conserva las instrucciones ajenas y exige la huella del recurso instalado.
async function planHostChanges(root: string, config: ProjectConfig, previous: Host[], files: Files, originals: Files, removals: Files, refreshAgents: boolean) {
  const installed = await readManifest(root)
  const hashes = installed.resources
  for (const host of previous.filter(h => !config.assistants.includes(h))) {
    const known = await nativeFiles([host], config.mode, root, hashes)
    for (const name of known.keys()) {
      if (!hashes[name] || name === '.nexo/activities.yaml') continue
      const old = await localFile(root, name)
      const part = old && managedPart(name, old)
      if (!old || !part || digest(part) !== hashes[name]) throw new Error('Revisá el recurso modificado antes de quitar el asistente: ' + name)
      if (name === hosts[host].instructions) {
        const start = old.indexOf(part)
        const tail = old.subarray(start + part.length)
        const newline = part.at(-1) === 10 ? 0 : tail[0] === 13 && tail[1] === 10 ? 2 : tail[0] === 10 ? 1 : 0
        const own = Buffer.concat([old.subarray(0, start), tail.subarray(newline)])
        if (own.length) {
          originals.set(name, old)
          files.set(name, own)
        } else removals.set(name, old)
      } else removals.set(name, old)
      delete hashes[name]
    }
  }
  await planNative(root, config.assistants, config.mode, files, originals, hashes, config.delegation, refreshAgents)
  files.set(manifestName, manifest(hashes))
  originals.set(manifestName, installed.raw)
  return hashes
}

// Prepara cambios en las secciones elegidas y conserva las demás.
export async function setup(root = process.cwd(), ui: Wizard = terminalWizard) {
  const { version, availableHosts } = await prepareWizard(ui)
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init para preparar el proyecto.')
  const { config, raw } = project
  const before = structuredClone(config)
  const previous: Host[] = config.assistants
  const repos = await readRepos(root)
  const enabled = await enabledUtilities(root)
  const environments: { name: string; scope: string; window?: string }[] = JSON.parse((await localFile(root, '.nexo/local/environments.json'))?.toString() ?? '[]')
  ui.note([config.mode, previous.join(', '), Object.keys(config.integrations ?? {}).join(', '),
  'Engram ' + (config.memory ? 'activo' : 'desactivado'), repos.length + ' repositorios',
  'Ambientes: ' + (environments.map(e => e.name + ' (' + e.scope + (e.window ? ', UTC ' + e.window : '') + ')').join(', ') || 'ninguno'), 'Utilidades: ' + (enabled.join(', ') || 'ninguna')].join(' · '))
  const sections = await ui.multiselect({
    message: '¿Qué querés cambiar?', required: false, options: [
      ['hosts', 'Asistentes'], ['integrations', 'Integraciones de historias'], ['memory', 'Verificar memoria local'],
      ['repos', 'Repositorios y ramas'], ['environments', 'Ambientes de prueba'], ['utilities', 'Capacidades bajo demanda'], ['delegation', 'Delegación automática']
    ].map(([value, label]) => ({ value, label }))
  })
  const next = () => gettingStarted(config.assistants, config.mode === 'libre' ? root : undefined)
  const files: Files = new Map(), originals: Files = new Map()
  const removals: Files = new Map()
  if (sections.includes('hosts')) {
    config.assistants = await ui.multiselect<Host>({
      message: '¿Qué asistentes querés usar?', required: true, initialValues: previous.filter(host => availableHosts.includes(host)),
      options: availableHosts.map(value => ({ value, label: value === 'codex' ? 'Codex' : 'Claude Code' }))
    })
  }
  if (sections.includes('delegation')) {
    config.delegation = await ui.select({ message: '¿Cómo querés delegar las actividades?', initialValue: config.delegation,
      options: [{ value: 'auto', label: 'Usar subagentes cuando la actividad lo indique' }, { value: 'off', label: 'Trabajar en la sesión principal' }] })
  }
  const changedDelegation = config.delegation !== before.delegation
  const hashes = sections.includes('hosts') || changedDelegation
    ? await planHostChanges(root, config, previous, files, originals, removals, changedDelegation) : undefined
  if (config.assistants.some(host => !availableHosts.includes(host)))
    throw new Error('Falta un asistente configurado. Instalalo o elegí la sección Asistentes en nexo setup.')
  if (sections.includes('integrations')) {
    config.integrations = await chooseIntegrations(config.integrations, ui)
  } else if (config.integrations?.jira?.method === 'acli') await requireTool('acli', ui)
  const removed = previous.filter(h => !config.assistants.includes(h))
  if (removed.length && config.memory) mergeMemory(await memoryPlan(root, removed, config.memory, true), files, originals)
  const plan = await memoryPlan(root, config.assistants, config.memory, false, version)
  mergeMemory(plan, files, originals)
  config.memory = plan.memory
  if (config.integrations) delete config.integrations.engram
  if (sections.includes('repos')) await wizardInventory(root, files, originals, ui)
  if (sections.includes('utilities')) {
    const ids = await ui.multiselect({
      message: '¿Qué utilidades querés habilitar?', required: false, initialValues: enabled,
      options: Object.entries(utilities).map(([value, u]) => ({ value, label: value, hint: u.purpose }))
    })
    await privatePlan(root, setupRecords.utilities, ids, files, originals)
  }
  if (sections.includes('environments')) {
    const list: { name: string; scope: string; window: string }[] = []
    for (;;) {
      const name = await ui.text({ message: '¿Qué ambiente de pruebas autorizás? Dejalo vacío para terminar.', required: false, defaultValue: '' })
      if (!name) break
      if (!/^[\w.-]{1,64}$/.test(name) || /^(prod|production|producción)$/i.test(name) || list.some(e => e.name === name))
        throw new Error('Elegí un identificador único para un ambiente de prueba.')
      const scope = await ui.text({ message: '¿Qué operaciones funcionales están autorizadas? Omití credenciales y datos personales.' })
      const window = await ui.text({ message: '¿En qué horario UTC? (HH:MM-HH:MM, opcional)', required: false, defaultValue: '' })
      if (!scope.trim() || window && !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(window)) throw new Error('Revisá el alcance y el horario UTC.')
      list.push({ name, scope, window })
    }
    await privatePlan(root, setupRecords.environments, list, files, originals)
  }
  await formatterPlan(root, files, originals, hashes)
  await privacyPlan(root, files, originals)
  if (!isDeepStrictEqual(before,config)) {
    const doc = parseDocument(raw.toString())
    for (const key of ['assistants','integrations','memory','delegation'] as const) {
      if (isDeepStrictEqual(before[key],config[key])) continue
      if (config[key] === undefined) doc.delete(key)
      else doc.set(key,config[key])
    }
    files.set(configName,doc.toString())
    originals.set(configName,raw)
  }
  if (!files.size && !removals.size) {
    const refresh = await planInventoryRefresh(root)
    for (const [path, content] of refresh.files) files.set(path, content)
    for (const [path, content] of refresh.originals) originals.set(path, content)
    const pending = await migrationPending(root, plan.memory.project)
    if (!files.size && !pending) return 'La configuración está al día.\n' + next()
    if (pending) ui.note('Hay reglas de conocimiento pendientes de migrar a Engram.', 'warn')
  }
  ui.note([...files.keys(), ...[...removals.keys()].map(name => 'Quitar ' + name)].join('\n'))
  if (!await ui.confirm({ message: '¿Querés guardar los cambios elegidos?', initialValue: false })) throw new Error('Operación cancelada.')
  await applyPlan(root, files, originals, undefined, removals)
  await migrateKnowledge(root)
  await refreshInventory(root)
  return 'Cambios guardados.\n' + next()
}
