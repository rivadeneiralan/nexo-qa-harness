import { withEngram } from './engram-mcp.js'
import { contextStatus } from './context.js'
import { utilitiesReport } from './utilities.js'
import { loadInventory } from './repo-inventory.js'
import { readRepos, repoReport, summarizeRepos } from './repos.js'
import { memoryPlan } from './memory.js'
import { checkSession, methodOf } from './jira.js'
import { spawnSync } from 'node:child_process'
import { readSource } from './config.js'
import { localFile } from './native.js'
import { nodeRange, readProject } from './project.js'
import { inspectResources } from './update.js'
import { workModes } from './ui.js'

export async function doctor(version: string, verbose = false) {
  const root = process.cwd()
  const report = [`Nexo ${version} · Node ${process.version} · requiere Node ${nodeRange}`]
  const project = await readProject(root)
  for (const tool of ['git', 'codex', 'claude']) {
    const found = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [tool], { stdio: 'ignore' }).status === 0
    const required = tool === 'git' ? project?.config.mode === 'seed' : project?.config.assistants.includes(tool)
    report.push(`${tool}: ${found ? 'disponible' : 'ausente'}${required ? ' (requerido por el proyecto)' : ''}`)
  }
  try {
    report.push((await readSource()) ? 'El catálogo predeterminado está configurado.' : 'Sin catálogo predeterminado. Podés indicar uno al elegir una plantilla.')
  } catch { report.push('La configuración del catálogo es inválida. Revisala con nexo configure.') }
  if (project) {
    const { mode, integrations } = project.config
    report.push(await contextStatus(root))
    report.push('Modo: ' + workModes.find(option => option.value === mode)?.label)
    for (const name of ['.nexo/context/project.md', '.nexo/context/testing.md'])
      report.push(name + (await localFile(root, name) ? ' disponible' : ' ausente'))
    if (integrations?.jira) {
      try {
        const method = methodOf(integrations.jira)
        if (method === 'acli') {
          checkSession(integrations.jira)
          report.push('Jira por ACLI: cuenta y sitio verificados.')
        } else {
          report.push('Jira por MCP: comprobá el acceso a ' + integrations.jira.instance + ' desde tu asistente.')
          if (method === 'mcp-acli') report.push('ACLI se verifica solo si necesitás usarlo porque MCP no está disponible.')
        }
      } catch (err) { report.push('Jira: ' + (err as Error).message) }
    }
    if (project.config.memory) {
      try {
        const plan = await memoryPlan(root, project.config.assistants, project.config.memory)
        if (!plan.files.size) await withEngram(root, plan.memory.project, async () => {})
        report.push('Engram ' + plan.version + (plan.files.size ? ': revisá los registros con nexo memory enable.' : ': registros locales presentes. Verificá mem_current_project en el asistente.'))
      } catch (err) { report.push('Engram bloqueado: ' + (err as Error).message) }
    } else report.push('Falta la memoria obligatoria. Ejecutá nexo memory enable para conectarla.')
    try {
      const inventory = await loadInventory(root)
      if (inventory) report.push('Clones conocidos: ' + inventory.clones.length + '. Ausentes: ' + inventory.clones.filter(c => c.absent).length +
        '. Avisos de discovery: ' + inventory.warnings.length + '. Marcadores .git inválidos o inaccesibles: ' +
        inventory.warnings.filter(message=>message.includes('.git')).length + '. Detalle local en nexo repos.')
      else report.push(summarizeRepos(await repoReport(await readRepos(root))))
    } catch (err) { report.push((err as Error).message) }
    try {
      for (const u of await utilitiesReport(root)) report.push(u.id + ': ' + u.status)
      report.push('Utilidades bajo demanda: consultá nexo utilities for matrix, data, web o mobile.')
    } catch { report.push('Revisá la selección local de utilidades.') }
    if (integrations?.azure) report.push('Azure seleccionado. Acceso remoto sin comprobar.')
    try {
      const status = await inspectResources(root, project.config)
      report.push('Versión de los recursos: ' + status.installedVersion)
      if (verbose) report.push(...status.report)
      if (status.files.size) report.push('Hay recursos para actualizar. Revisalos con nexo update.')
      else if (!status.conflicts.length) report.push('Los recursos están al día.')
      report.push(...status.conflicts.map(name => 'Conflicto: ' + name))
    } catch { report.push('Recursos incompatibles. Revisá .nexo/managed.json y las rutas nativas.') }
  } else report.push('Todavía no inicializaste Nexo en este proyecto. Ejecutá nexo init para comenzar.')
  report.push('Autenticación de asistentes sin comprobar.')
  return report.join('\n')
}
