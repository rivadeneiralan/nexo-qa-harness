import { bootstrapSummary } from './capabilities.js'
import { privatePlan, privacyPlan } from './private.js'
import { chooseRepos } from './repos.js'
import { memoryPlan, prepareEngram } from './memory.js'
import { confirm, multiselect, select, text } from '@clack/prompts'
import { stringify } from 'yaml'
import { chooseDestination, gettingStarted, installAt, namePackage } from './destination.js'
import { basename, join } from 'node:path'
import { configName, manifestName, readManifest, manifest, readProject } from './project.js'
import { discover } from './discovery.js'
import { chooseIntegrations } from './stories.js'
import { planNative, type Host } from './native.js'
import { chooseSource } from './config.js'
import { applyPlan, checkPlan, statIfPresent, type Files } from './install.js'
import { collectSeed } from './seeds.js'
import { answer, workModes } from './ui.js'

export async function init(root = process.cwd()) {
  const originals: Files = new Map()
  const project = await readProject(root)
  const previous = project?.config
  let hashes: Record<string, string> = {}
  if (project) {
    if (previous.mode !== 'libre') return 'Ya inicializaste Nexo en este proyecto.\n' + gettingStarted(root, previous.assistants)
    originals.set(configName, project.raw)
    const installed = await readManifest(root)
    originals.set(manifestName, installed.raw)
    hashes = installed.resources
  }
  const mode = answer(await select({ message: '¿Cómo querés trabajar en este proyecto?', options: workModes }))
  if (previous && mode !== 'adopt') return 'Ya configuraste este proyecto para trabajar con QA funcional. Si querés incorporar automatización, elegí «Integrar un framework existente».\n' + gettingStarted(root, previous.assistants)
  const assistants: Host[] = previous?.assistants ?? answer(await multiselect<Host>({ message: '¿Con qué asistentes vas a trabajar?', required: true, options: [
    { value: 'codex', label: 'Codex' }, { value: 'claude', label: 'Claude Code' }
  ] }))
  let files: Files = new Map()
  let executable = new Set<string>()
  let destination
  let seed
  if (mode === 'seed') {
    const source = await chooseSource()
    const result = await collectSeed(source, async entries => answer(await select({
      message: '¿Qué plantilla querés utilizar?',
      options: entries.map(entry => ({
        value: entry.id,
        label: entry.name,
        hint: [entry.technologies?.join(', '), entry.description].filter(Boolean).join(' · ')
      }))
    })))
    files = result.files
    executable = result.executable
    seed = result.seed
    destination = await chooseDestination(root)
    root = destination.root
    if (destination.create) namePackage(files, basename(root))
  }
  const discovery = mode === 'libre' ? undefined : await discover(root, files)
  if (mode === 'adopt' && discovery && !discovery.framework)
    discovery.framework = answer(await text({ message: '¿Qué framework utilizás? (opcional)', defaultValue: '' })) || undefined
  const context = {
    'project.md': '# Proyecto\n\nDocumentá alcance, fuentes y preguntas abiertas.\n',
    'testing.md': discovery
      ? '# Pruebas\n\nIndicios observados: ' + (discovery.evidence.join(', ') || 'ninguno') + '\nFramework: ' + (discovery.framework || 'desconocido') + '\nComandos y convenciones pendientes de verificar.\n'
      : '# QA funcional\n\nRevisá historias, diseñá casos y documentá resultados observados.\n'
  }
  for (const [name, body] of Object.entries(context)) {
    const path = '.nexo/context/' + name
    if (!previous || !await statIfPresent(join(root, path))) files.set(path, body)
  }
  const integrations = previous?.integrations ?? await chooseIntegrations()
  let memory = previous?.memory
  if (integrations.engram) {
    try {
      const version = await prepareEngram(true)
      if (version) {
        const plan = await memoryPlan(root, assistants, undefined, false, version)
        for (const path of plan.files.keys()) if (files.has(path)) throw new Error('Colisión en ' + path)
        for (const [path, content] of plan.files) files.set(path, content)
        for (const [path, data] of plan.originals) originals.set(path, data)
        memory = plan.memory
        delete integrations.engram
      }
    } catch (err) {
      if ((err as Error).message === 'Operación cancelada.') throw err
      console.log((err as Error).message)
    }
    if (integrations.engram) console.log('Engram quedó pendiente. Cuando esté disponible, ejecutá nexo memory enable.')
  }
  if (!previous) {
    const selected = await chooseRepos(root)
    if (selected.length) await privatePlan(root, 'repos', selected, files, originals)
  }
  await privacyPlan(root, files, originals)
  await planNative(root, assistants, mode, files, originals, hashes)
  files.set(manifestName, manifest(hashes))
  files.set(configName, stringify({ ...previous, mode, assistants, seed, discovery, integrations, memory }))
  await checkPlan(root, files, originals)
  console.log([...files.keys()].join('\n'))
  const assistantNames = assistants.map(host => host === 'codex' ? 'Codex' : 'Claude Code').join(' o ')
  console.log([
    '',
    `Al confirmar, Nexo prepara tu proyecto de QA en un solo paso (${files.size} archivos en ${root}).`,
    'Durante la configuración, Nexo consulta datos de Git de los repositorios de producto que vinculás, sin copiar ni enviar su código.',
    `Después abrís ${assistantNames} con tu sesión habitual. Nexo no te pide credenciales del asistente.`
  ].join('\n'))
  if (!answer(await confirm({ message: '¿Querés aplicar estos cambios?', initialValue: false }))) throw new Error('Operación cancelada.')
  const install = () => applyPlan(root, files, originals, executable)
  if (destination) await installAt(destination, install)
  else await install()
  return 'Nexo ya está configurado en este proyecto.\n' + await bootstrapSummary(root) + '\n' + gettingStarted(root, assistants, destination ? files : undefined)
}
