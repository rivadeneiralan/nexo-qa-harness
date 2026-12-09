import { formatterPlan } from './formatter.js'
import { defaultDelegation } from './config.js'
import { requireTool } from './checks.js'
import { migrateKnowledge, migrationPending } from './learnings.js'
import { refreshInventory } from './capabilities.js'
import { privacyPlan } from './private.js'
import { wizardInventory } from './repo-inventory.js'
import { configureMemory, memoryPlan, mergeMemory, prepareWizard } from './memory.js'
import { terminalWizard, type Wizard } from './wizard.js'
import { stringify } from 'yaml'
import { chooseDestination, gettingStarted, installAt, namePackage } from './destination.js'
import { basename, join } from 'node:path'
import { configName, manifestName, readManifest, manifest, readProject } from './project.js'
import { discover } from './discovery.js'
import { chooseIntegrations } from './stories.js'
import { type Host } from './hosts.js'
import { planNative } from './native.js'
import { applyPlan, checkPlan, statIfPresent, type Files } from './install.js'
import { collectSeed } from './seeds.js'
import { workModes } from './ui.js'

async function connectExisting(ui: Wizard, root: string, project: NonNullable<Awaited<ReturnType<typeof readProject>>>, version: string, message: string) {
  const files: Files = new Map(), originals: Files = new Map()
  await formatterPlan(root, files, originals)
  await configureMemory(root, project, files, originals, version)
  const pending = project.config.memory && await migrationPending(root, project.config.memory.project)
  if (files.size || pending) {
    if (files.size) ui.note([...files.keys()].join('\n'))
    if (pending) ui.note('Hay reglas de conocimiento pendientes de migrar a Engram.', 'warn')
    if (!await ui.confirm({ message: '¿Querés aplicar estos cambios en el proyecto?', initialValue: false })) throw new Error('Operación cancelada.')
    await applyPlan(root, files, originals)
    await migrateKnowledge(root)
  }
  return message + '\n' + gettingStarted(project.config.assistants, project.config.mode === 'libre' ? root : undefined)
}

// Prepara los recursos del modo elegido y aplica el plan después de confirmarlo.
export async function init(root = process.cwd(), ui: Wizard = terminalWizard) {
  const { version, availableHosts } = await prepareWizard(ui)
  const originals: Files = new Map()
  const project = await readProject(root)
  const previous = project?.config
  let hashes: Record<string, string> = {}
  if (project) {
    if (project.config.assistants.some(host => !availableHosts.includes(host)))
      throw new Error('Falta un asistente configurado. Instalalo o elegí otro con nexo setup.')
    if (previous?.integrations?.jira?.method === 'acli') await requireTool('acli', ui)
    if (project.config.mode !== 'libre') return connectExisting(ui, root, project, version, 'Ya inicializaste Nexo en este proyecto.')
    originals.set(configName, project.raw)
    const installed = await readManifest(root)
    originals.set(manifestName, installed.raw)
    hashes = installed.resources
  }
  const mode = await ui.select({ message: '¿Cómo querés trabajar en este proyecto?', options: workModes })
  if (project && mode !== 'adopt') return connectExisting(ui, root, project, version, 'Ya configuraste este proyecto para trabajar con QA funcional.')
  const assistants: Host[] = previous?.assistants ?? await ui.multiselect<Host>({ message: '¿Con qué asistentes vas a trabajar?', required: true, options:
    availableHosts.map(value => ({ value, label: value === 'codex' ? 'Codex' : 'Claude Code' })) })
  let files: Files = new Map()
  let executable = new Set<string>()
  let destination
  let seed
  if (mode === 'seed') {
    const result = await collectSeed(entries => ui.select({
      message: '¿Qué plantilla querés utilizar?',
      options: entries.map(entry => ({
        value: entry.id,
        label: entry.name,
        hint: [entry.technologies?.join(', '), entry.description].filter(Boolean).join(' · ')
      }))
    }))
    files = result.files
    executable = result.executable
    seed = result.seed
    destination = await chooseDestination(root, ui)
    if (destination.git) await requireTool('git', ui)
    root = destination.root
    if (destination.create) namePackage(files, basename(root))
  } else if (mode === 'libre') {
    destination = await chooseDestination(root, ui, 'libre')
    root = destination.root
    if (await readProject(root)) throw new Error('Esa carpeta ya está configurada con Nexo. Abrí el asistente ahí para retomar tu trabajo o ejecutá nexo setup para cambiar la configuración.')
  }
  const discovery = mode === 'libre' ? undefined : await discover(root, files)
  const guidePath = ['testing.md', 'README.md'].find(path => files.has(path))
  const seedGuide = guidePath
    ? `\nPara la primera auditoría, leé la [guía de pruebas del framework](../../${guidePath}) y contrastá sus convenciones con la configuración y las pruebas del proyecto.\n`
    : ''
  const context = {
    'project.md': '# Proyecto\n\nDocumentá alcance, fuentes y preguntas abiertas.\n',
    'testing.md': discovery
      ? '# Pruebas\n\nIndicios observados: ' + (discovery.evidence.join(', ') || 'ninguno') + '\nFramework: ' + (discovery.framework || 'desconocido') + '\nComandos y convenciones pendientes de verificar.\n' + seedGuide
      : '# QA funcional\n\nRevisá historias, diseñá casos y documentá resultados observados.\n'
  }
  for (const [name, body] of Object.entries(context)) {
    const path = '.nexo/context/' + name
    if (!previous || !await statIfPresent(join(root, path))) files.set(path, body)
  }
  const integrations = previous?.integrations ?? await chooseIntegrations(undefined, ui)
  const memorySetup = await memoryPlan(root, assistants, previous?.memory, false, version)
  mergeMemory(memorySetup, files, originals)
  const memory = memorySetup.memory
  delete integrations.engram
  if (!previous) {
    await wizardInventory(root, files, originals, ui)
  }
  await privacyPlan(root, files, originals)
  const delegation = previous?.delegation ?? defaultDelegation
  await planNative(root, assistants, mode, files, originals, hashes, delegation)
  files.set(manifestName, manifest(hashes))
  files.set(configName, stringify({ ...previous, mode, assistants, delegation, seed, discovery, integrations, memory }))
  await formatterPlan(root, files, originals, hashes)
  await checkPlan(root, files, originals)
  ui.note([...files.keys()].join('\n'))
  const assistantNames = assistants.map(host => host === 'codex' ? 'Codex' : 'Claude Code').join(' o ')
  ui.note([
    '',
    `Al confirmar, Nexo prepara tu proyecto de QA en un solo paso (${files.size} archivos en ${root}).`,
    'Durante la configuración, Nexo consulta datos de Git de los repositorios de producto que vinculás, sin copiar ni enviar su código.',
    `Después abrís ${assistantNames} con tu sesión habitual. Nexo no te pide credenciales del asistente.`
  ].join('\n'))
  if (!await ui.confirm({ message: '¿Querés aplicar estos cambios?', initialValue: false })) throw new Error('Operación cancelada.')
  const install = () => applyPlan(root, files, originals, executable)
  if (destination) await installAt(destination, install)
  else await install()
  if (previous) await migrateKnowledge(root)
  await refreshInventory(root)
  return 'Nexo está listo.\n' + gettingStarted(assistants, mode === 'libre' || destination?.create ? root : undefined)
}
