import { preflight } from './checks.js'
import { spawnSync } from 'node:child_process'
import { terminalWizard, type Wizard } from './wizard.js'
import { binaryInstaller } from './engram-install.js'
import { release } from './engram-mcp.js'
import { homedir } from 'node:os'
import { applyPlan, type Files } from './install.js'
import { readProject, configName } from './project.js'
import { migrateKnowledge } from './learnings.js'
import { parseDocument } from 'yaml'

import { installGuide } from './engram-version.js'
import { memoryPlan, mergeMemory } from './memory-plan.js'
export { engramVersion, installGuide } from './engram-version.js'
export { memoryPlan, mergeMemory } from './memory-plan.js'

// Comprueba el protocolo real y ofrece instalación únicamente con una elección explícita.
async function prepare(interactive: boolean, ui: Wizard, requireHost: boolean) {
  const brew = ['brew', 'install', 'gentleman-programming/tap/engram']
  const go = ['go', 'install', 'github.com/Gentleman-Programming/engram/v3/cmd/engram@v3.7.2']
  for (;;) {
    const { checks, engram, availableHosts } = await preflight(undefined, requireHost)
    if (interactive) ui.checks(checks)
    const blocked = checks.find(check => check.status === 'block')
    if (!blocked && engram.version) {
      if (interactive && ui.graphical) {
        const action = await ui.select({ message: 'Dependencias para configurar Nexo', options: [
          { value: 'continue', label: 'Continuar', action: 'continue' }, { value: 'retry', label: 'Volver a analizar las dependencias', action: 'retry' }
        ] })
        if (action === 'retry') continue
      }
      return { version: engram.version, availableHosts }
    }
    if (!interactive) throw new Error([blocked?.message, blocked?.action].filter(Boolean).join(' '))
    if (!engram.missing || blocked?.id !== 'memory.engram') {
      const action = await ui.select({ message: 'Resolvé el bloqueo para continuar.', options: [
        { value: 'retry', label: 'Volver a analizar las dependencias', action: 'retry' }, { value: 'later', label: 'Cancelar la configuración', action: 'cancel' }
      ] })
      if (action === 'later') throw new Error('Operación cancelada.')
      continue
    }
    ui.note(process.platform === 'win32' ? 'Para la descarga directa, incluí %APPDATA%\\npm en tu PATH.' :
      'Para la descarga directa, incluí ~/.local/bin o ~/bin en tu PATH.')
    const binary = binaryInstaller()
    const installers = (process.platform === 'win32' ? [go] : [brew, go]).filter(([program]) =>
      spawnSync(program, [program === 'go' ? 'version' : '--version'], { cwd: homedir(), windowsHide: true, timeout: 3000, stdio: 'ignore' }).status === 0)
    const action = await ui.select({ message: '¿Cómo querés continuar con Engram?', options: [
      { value: 'retry', label: 'Volver a analizar las dependencias', action: 'retry' },
      ...(binary ? [{ value: 'download', label: binary.label, hint: binary.hint }] : []),
      ...installers.map(command => ({ value: command[0], label: 'Instalar ahora con ' + command[0], hint: command.join(' ') })),
      { value: 'later', label: 'Cancelar la configuración', action: 'cancel' }
    ] })
    if (action === 'later') throw new Error('Configuración cancelada. Instalá Engram ' + release + ' y volvé a ejecutar el comando.')
    if (action === 'download' && binary) {
      try {
        ui.note('Descargando y verificando Engram…')
        await binary.install()
      } catch (err) { throw new Error('No pudimos instalar Engram. ' + (err as Error).message + ' Revisá el destino o instalalo manualmente desde ' + installGuide) }
    }
    const command = installers.find(([program]) => action === program)
    if (command) {
      ui.note('Instalando Engram con ' + command[0] + '…')
      const result = spawnSync(command[0], command.slice(1), { cwd: homedir(), stdio: 'ignore', windowsHide: true })
      if (result.status !== 0) throw new Error('La instalación no terminó. Revisá los permisos o instalá Engram desde ' + installGuide)
      else if (action === 'go') ui.note('Verificá que el directorio de binarios de Go esté en tu PATH. Si lo agregaste recién, abrí otra terminal y ejecutá nexo memory enable.')
    }
  }
}

// El wizard necesita al menos un asistente disponible para configurar sus recursos.
export function prepareWizard(ui: Wizard) {
  return prepare(true, ui, true)
}

// La reparación de memoria también puede ejecutarse antes de elegir el asistente del proyecto.
export async function prepareEngram(interactive: boolean, ui: Wizard = terminalWizard) {
  return (await prepare(interactive, ui, false)).version
}

// Prepara la migración del registro de memoria respetando el resto del YAML.
export async function configureMemory(root: string, p: NonNullable<Awaited<ReturnType<typeof readProject>>>, files: Files, originals: Files, version: string) {
  const plan = await memoryPlan(root, p.config.assistants, p.config.memory, false, version)
  mergeMemory(plan, files, originals)
  if (!p.config.memory || p.config.integrations?.engram) {
    const doc = parseDocument(p.raw.toString())
    doc.set('memory', plan.memory)
    if (p.config.integrations?.engram) doc.deleteIn(['integrations', 'engram'])
    files.set(configName, doc.toString())
    originals.set(configName, p.raw)
  }
}

// Aplica la reparación local de memoria y verifica las reglas pendientes.
export async function memoryCommand(action: string, root = process.cwd()) {
  if (action !== 'enable') throw new Error('Engram es obligatorio. Usá nexo memory enable para reparar la conexión.')
  const p = await readProject(root)
  if (!p) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  const version = await prepareEngram(Boolean(process.stdin.isTTY && process.stdout.isTTY))
  const files: Files = new Map(), originals: Files = new Map()
  await configureMemory(root, p, files, originals, version)
  await applyPlan(root, files, originals)
  await migrateKnowledge(root)
  return 'Reiniciá el asistente, autorizá nexo-engram y verificá mem_current_project.'
}
