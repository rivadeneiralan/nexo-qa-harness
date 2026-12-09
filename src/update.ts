import { formatterPlan } from './formatter.js'
import { migrateKnowledge } from './learnings.js'
import { configureMemory, prepareEngram } from './memory.js'
import { privacyPlan } from './private.js'
import { confirm } from '@clack/prompts'
import { applyPlan, checkPlan, type Files } from './install.js'
import { digest, localFile } from './local-files.js'
import type { DelegationMode } from './config.js'
import { managedPart, sharedInstructions, type Host } from './hosts.js'
import { nativeFiles } from './native.js'
import { manifest, manifestName, readManifest, readProject, version } from './project.js'
import { answer } from './ui.js'

export { managedPart } from './hosts.js'

// Compara las huellas instaladas con los archivos actuales sin aplicar reparaciones.
export async function inspectResources(root: string, config: { assistants: Host[]; mode: string; delegation?: DelegationMode }) {
  const installed = await readManifest(root)
  const files: Files = new Map()
  const originals: Files = new Map()
  const conflicts: string[] = []
  const report: string[] = []
  const hashes = { ...installed.resources }
  for (const [name, desired] of await nativeFiles(config.assistants, config.mode, root, hashes, undefined, config.delegation)) {
    const data = await localFile(root, name)
    const part = data && managedPart(name, data)
    const expected = installed.resources[name]
    if (!expected && !data) {
      files.set(name, sharedInstructions(name) ? desired + '\n' : desired)
      hashes[name] = digest(desired)
      report.push(name + ' nuevo')
      continue
    }
    if (!expected || !data || !part || digest(part) !== expected) {
      conflicts.push(name + (data ? ' (modificado o ajeno)' : ' (ausente)'))
      continue
    }
    if (digest(desired) === expected) {
      report.push(name + ' vigente')
      continue
    }
    const start = data.indexOf(part)
    const eol = sharedInstructions(name) ? part.toString().match(/\r?\n$/)?.[0] ?? '' : ''
    const replacement = eol ? Buffer.from(desired + eol) : Buffer.from(desired)
    files.set(name, Buffer.concat([data.subarray(0, start), replacement, data.subarray(start + part.length)]))
    originals.set(name, data)
    hashes[name] = digest(desired)
    report.push(name + ' actualizable')
  }
  await formatterPlan(root, files, originals, hashes, false)
  await privacyPlan(root,files,originals)
  if (files.size || installed.version !== version) {
    files.set(manifestName, manifest(hashes))
    originals.set(manifestName, installed.raw)
  }
  return { files, originals, conflicts, report, installedVersion: installed.version }
}

// Actualiza recursos gestionados tras comprobar conflictos y confirmar el plan.
export async function update(root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Todavía no inicializaste Nexo en este proyecto. Ejecutá nexo init para comenzar.')
  const checked = await prepareEngram(Boolean(process.stdin.isTTY && process.stdout.isTTY))
  const { files, originals, conflicts } = await inspectResources(root, project.config)
  if (conflicts.length) {
    if (files.size) console.log('Cambios pendientes:\n' + [...files.keys()].join('\n'))
    throw new Error('Compará estos archivos con la versión instalada y restaurá el original antes de reintentar:\n' + conflicts.join('\n'))
  }
  await configureMemory(root, project, files, originals, checked)
  if (!files.size) {
    await migrateKnowledge(root)
    return 'Los recursos están al día.'
  }
  await checkPlan(root, files, originals)
  console.log([...files.keys()].join('\n'))
  if (!answer(await confirm({ message: '¿Querés actualizar estos recursos?', initialValue: false }))) throw new Error('Operación cancelada.')
  await applyPlan(root, files, originals)
  await migrateKnowledge(root)
  return 'Actualizamos los recursos de Nexo.'
}
