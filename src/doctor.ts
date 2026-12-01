import { utilitiesReport } from './utilities.js'
import { readRepos, repoReport } from './repos.js'
import { memoryPlan } from './memory.js'
import { checkSession, methodOf } from './jira.js'
import { spawnSync } from 'node:child_process'
import { readSource } from './config.js'
import { localFile } from './native.js'
import { nodeRange, readProject } from './project.js'
import { inspectResources } from './update.js'
import { workModes } from './ui.js'

export async function doctor(version: string) {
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
    report.push('Modo: ' + workModes.find(option => option.value === mode)?.label)
    for (const name of ['.nexo/context/project.md', '.nexo/context/testing.md'])
      report.push(name + (await localFile(root, name) ? ' disponible' : ' ausente'))
    if (integrations?.jira) {
      try {
        const method = methodOf(integrations.jira)
        report.push('Jira: ' + method)
        if (method !== 'acli') report.push('MCP: verificá el sitio y el consentimiento en tu asistente.')
        if (method !== 'mcp') { checkSession(integrations.jira); report.push('ACLI: cuenta OAuth y sitio verificados.') }
      } catch (err) { report.push((err as Error).message) }
    }
    if (project.config.memory) {
      try {
        const plan = await memoryPlan(root, project.config.assistants, project.config.memory)
        report.push('Engram ' + plan.version + (plan.files.size ? ': revisá los registros con nexo memory enable.' : ': registros locales presentes. Verificá mem_current_project en el asistente.'))
      } catch (err) { report.push('Memoria opcional: ' + (err as Error).message) }
    } else report.push(integrations?.engram ? 'Engram pendiente. Ejecutá nexo memory enable para conectarlo.' : 'Memoria local deshabilitada.')
    try {
      const repos = await repoReport(await readRepos(root))
      report.push(repos.length ? 'Repositorios del producto: ' + JSON.stringify(repos) : 'Sin repositorios del producto seleccionados.')
    } catch (err) { report.push((err as Error).message) }
    try {
      for (const u of await utilitiesReport(root)) report.push(u.id + ': ' + u.status)
    } catch { report.push('Revisá la selección local de utilidades.') }
    if (integrations?.azure) report.push('Azure seleccionado. Acceso remoto sin comprobar.')
    try {
      const status = await inspectResources(root, project.config)
      report.push('Versión de los recursos: ' + status.installedVersion, ...status.report,
        ...status.conflicts.map(name => 'Conflicto: ' + name))
    } catch { report.push('Recursos incompatibles. Revisá .nexo/managed.json y las rutas nativas.') }
  } else report.push('Todavía no inicializaste Nexo en este proyecto. Ejecutá nexo init para comenzar.')
  report.push('Autenticación de asistentes sin comprobar.')
  return report.join('\n')
}
