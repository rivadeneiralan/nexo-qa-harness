import { migrateKnowledge } from './learnings.js'
import { bootstrapSummary } from './capabilities.js'
import { confirm, multiselect, text } from '@clack/prompts'
import { parseDocument } from 'yaml'
import { isDeepStrictEqual } from 'node:util'
import { answer } from './ui.js'
import { applyPlan, type Files } from './install.js'
import { configName, manifest, manifestName, readManifest, readProject } from './project.js'
import { digest, hosts, localFile, nativeFiles, planNative, type Host } from './native.js'
import { managedPart } from './update.js'
import { privacyPlan, privatePlan } from './private.js'
import { wizardInventory } from './repo-inventory.js'
import { readRepos } from './repos.js'
import { chooseIntegrations } from './stories.js'
import { memoryPlan, mergeMemory, prepareEngram } from './memory.js'
import { enabledUtilities, utilities } from './utilities.js'
import { gettingStarted } from './destination.js'

export async function setup(root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init para preparar el proyecto.')
  const { config, raw } = project
  const version = await prepareEngram(true)
  const before = structuredClone(config)
  const previous: Host[] = config.assistants
  const repos = await readRepos(root)
  const enabled = await enabledUtilities(root)
  const environments: { name: string; scope: string; window?: string }[] = JSON.parse((await localFile(root, '.nexo/local/environments.json'))?.toString() ?? '[]')
  console.log([config.mode, previous.join(', '), Object.keys(config.integrations ?? {}).join(', '),
  'Engram ' + (config.memory ? 'activo' : 'desactivado'), repos.length + ' repositorios',
  'Ambientes: ' + (environments.map(e => e.name + ' (' + e.scope + (e.window ? ', UTC ' + e.window : '') + ')').join(', ') || 'ninguno'), 'Utilidades: ' + (enabled.join(', ') || 'ninguna')].join(' · '))
  const sections = answer(await multiselect({
    message: '¿Qué querés cambiar?', required: false, options: [
      ['hosts', 'Asistentes'], ['integrations', 'Integraciones de historias'], ['memory', 'Verificar memoria local'],
      ['repos', 'Repositorios y ramas'], ['environments', 'Ambientes de prueba'], ['utilities', 'Capacidades bajo demanda']
    ].map(([value, label]) => ({ value, label }))
  }))
  const next = () => gettingStarted(root, config.assistants)
  const files: Files = new Map(), originals: Files = new Map()
  const removals: Files = new Map()
  if (sections.includes('hosts')) {
    config.assistants = answer(await multiselect<Host>({
      message: '¿Qué asistentes querés usar?', required: true, initialValues: previous,
      options: [{ value: 'codex', label: 'Codex' }, { value: 'claude', label: 'Claude Code' }]
    }))
    const installed = await readManifest(root)
    const hashes = installed.resources
    for (const host of previous.filter(h => !config.assistants.includes(h))) {
      const known = await nativeFiles([host], config.mode, root, hashes)
      for (const name of known.keys()) {
        if (!hashes[name] || name === '.nexo/activities.yaml') continue
        const old = await localFile(root, name)
        const part = old && managedPart(name, old)
        if (!old || !part || digest(part) !== hashes[name]) throw new Error('Revisá el recurso modificado antes de quitar el asistente: ' + name)
        if (name === hosts[host].instructions && old.length !== part.length) {
          originals.set(name, old)
          files.set(name, old.toString().replace(part.toString(), ''))
        } else removals.set(name, old)
        delete hashes[name]
      }
    }
    await planNative(root, config.assistants, config.mode, files, originals, hashes)
    files.set(manifestName, manifest(hashes))
    originals.set(manifestName, installed.raw)
  }
  if (sections.includes('integrations')) {
    config.integrations = await chooseIntegrations(config.integrations)
  }
  const removed = previous.filter(h => !config.assistants.includes(h))
  if (removed.length && config.memory) mergeMemory(await memoryPlan(root, removed, config.memory, true), files, originals)
  const plan = await memoryPlan(root, config.assistants, config.memory, false, version)
  mergeMemory(plan, files, originals)
  config.memory = plan.memory
  if (config.integrations) delete config.integrations.engram
  if (sections.includes('repos')) await wizardInventory(root,files,originals)
  if (sections.includes('utilities')) {
    const ids = answer(await multiselect({
      message: '¿Qué utilidades querés habilitar?', required: false, initialValues: enabled,
      options: Object.entries(utilities).map(([value, u]) => ({ value, label: value, hint: u.purpose }))
    }))
    await privatePlan(root, 'utilities', ids, files, originals)
  }
  if (sections.includes('environments')) {
    const list: { name: string; scope: string; window: string }[] = []
    for (;;) {
      const name = answer(await text({ message: '¿Qué ambiente de pruebas autorizás? Dejalo vacío para terminar.', defaultValue: '' }))
      if (!name) break
      if (!/^[\w.-]{1,64}$/.test(name) || /^(prod|production|producción)$/i.test(name) || list.some(e => e.name === name))
        throw new Error('Elegí un identificador único para un ambiente de prueba.')
      const scope = answer(await text({ message: '¿Qué operaciones funcionales están autorizadas? Omití credenciales y datos personales.' }))
      const window = answer(await text({ message: '¿En qué horario UTC? (HH:MM-HH:MM, opcional)', defaultValue: '' }))
      if (!scope.trim() || window && !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(window)) throw new Error('Revisá el alcance y el horario UTC.')
      list.push({ name, scope, window })
    }
    await privatePlan(root, 'environments', list, files, originals)
  }
  await privacyPlan(root, files, originals)
  if (!isDeepStrictEqual(before,config)) {
    const doc = parseDocument(raw.toString())
    for (const key of ['assistants','integrations','memory']) {
      if (isDeepStrictEqual(before[key],config[key])) continue
      if (config[key] === undefined) doc.delete(key)
      else doc.set(key,config[key])
    }
    files.set(configName,doc.toString())
    originals.set(configName,raw)
  }
  if (!files.size && !removals.size) {
    await migrateKnowledge(root)
    return await bootstrapSummary(root) + '\n' + next()
  }
  if (!answer(await confirm({ message: '¿Querés guardar los cambios elegidos?', initialValue: false }))) throw new Error('Operación cancelada.')
  await applyPlan(root, files, originals, undefined, removals)
  await migrateKnowledge(root)
  return await bootstrapSummary(root) + '\n' + next()
}
