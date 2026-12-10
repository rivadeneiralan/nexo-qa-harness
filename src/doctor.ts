import { frameworkInventory } from './capabilities.js'
import { hostPreferences } from './hosts.js'
import { withEngram } from './engram-mcp.js'
import { contextCheck } from './context.js'
import { utilityChecks } from './utilities.js'
import { loadInventory } from './repo-inventory.js'
import { readRepos, repoReport } from './repos.js'
import { memoryPlan } from './memory-plan.js'
import { checkSession, methodOf, MissingJiraSession } from './jira.js'
import { localFile } from './local-files.js'
import { readProject, type ProjectConfig } from './project.js'
import { inspectResources } from './update.js'
import { preflight, toolCheck, type Check } from './checks.js'
import { workModes } from './ui.js'

function unchecked(id: string, message: string): Check { return { id, status: 'not-checked', message } }

function jiraChecks(config: ProjectConfig): Check[] {
  const jira = config.integrations?.jira
  if (!jira) return [unchecked('integration.jira', 'Jira sin seleccionar.')]
  if (jira.instance) {
    try {
      const method = methodOf(jira)
      if (method === 'acli') {
        const cli = toolCheck('acli', true)
        if (cli.status === 'block') return [cli, unchecked('integration.jira', 'Sesión de ACLI sin comprobar.')]
        checkSession(jira)
        return [cli, { id: 'integration.jira', status: 'ok', message: 'Jira por ACLI: cuenta y sitio verificados.' }]
      }
      return [unchecked('integration.jira', 'Jira por MCP: comprobá el acceso desde tu asistente.' +
        (method === 'mcp-acli' ? ' ACLI se verifica solo si necesitás usarlo porque MCP no está disponible.' : ''))]
    } catch (error) {
      if (error instanceof MissingJiraSession) return [{ id: 'integration.jira', status: 'block',
        message: 'Falta una sesión válida de ACLI.', action: 'Si tenés autorizado el API token, ejecutá nexo jira login en tu terminal.' }]
    }
  }
  return [{ id: 'integration.jira', status: 'block', message: 'No pudimos verificar la configuración o la sesión de Jira.',
    action: 'Revisá nexo jira configure y, si usás ACLI, acli jira auth status.' }]
}

async function inventoryCheck(root: string): Promise<Check> {
  const id = 'repos.inventory'
  try {
    const data = await loadInventory(root)
    if (data) {
      const absent = data.clones.filter(c => c.absent).length
      const warnings = data.warnings.length
      return { id, status: absent || warnings ? 'warn' : 'ok',
        message: 'Clones conocidos: ' + data.clones.length + '. Ausentes: ' + absent + '. Avisos de discovery: ' + warnings +
          '. Marcadores .git inválidos o inaccesibles: ' + data.warnings.filter(m => m.includes('.git')).length + '.',
        action: absent || warnings ? 'Revisá el detalle local con nexo repos.' : undefined }
    }
    const rows = await repoReport(await readRepos(root))
    const failed = rows.some(row => 'error' in row || row.branches.some(branch => 'error' in branch))
    return { id, status: failed ? 'warn' : 'ok', message: rows.length ? 'Repositorios del producto seleccionados: ' + rows.length + '.' : 'Sin repositorios del producto seleccionados.',
      action: failed ? 'Revisá las ramas y ubicaciones con nexo repos.' : undefined }
  } catch { return { id, status: 'warn', message: 'El inventario local requiere revisión.', action: 'Revisá nexo repos configure.' } }
}

async function registration(root: string, config: ProjectConfig, version?: string): Promise<Check> {
  const id = 'memory.registration'
  const action = 'Ejecutá nexo memory enable para configurar la conexión de este proyecto.'
  if (!config.memory) return { id, status: 'block', message: 'Falta configurar Engram para consultar y guardar las reglas de este proyecto.', action }
  if (!version) return unchecked(id, 'Registro local pendiente de verificar con Engram disponible.')
  try {
    const plan = await memoryPlan(root, config.assistants, config.memory, false, version)
    if (!plan.files.size) {
      await withEngram(root, plan.memory.project, async () => {})
      return { id, status: 'ok', message: 'Registros locales de Engram presentes. Ámbito del proyecto verificado por MCP.' }
    }
  } catch { /* El detalle de archivos MCP ajenos queda en el proyecto. */ }
  return { id, status: 'block', message: 'Los registros de Engram están incompletos o difieren del proyecto.', action }
}

async function resourceCheck(root: string, config: ProjectConfig, verbose: boolean): Promise<Check> {
  const id = 'resources.managed'
  try {
    const result = await inspectResources(root, config)
    const conflict = result.conflicts.length > 0
    const version = /^\d+\.\d+\.\d+(?:[-+][\w.-]{1,48})?$/.test(result.installedVersion) ? result.installedVersion : 'desconocida'
    const lines = ['Versión de los recursos: ' + version]
    if (result.files.has('.prettierignore')) lines.push('Faltan exclusiones gestionadas en .prettierignore. Ejecutá nexo update.')
    if (verbose) lines.push(...result.report)
    lines.push(...result.conflicts.map(name => 'Conflicto: ' + name))
    if (!conflict && !result.files.size) lines.push('Los recursos están al día.')
    return { id, status: conflict ? 'block' : result.files.size ? 'warn' : 'ok', message: lines.join('\n'),
      action: conflict ? 'Revisá los conflictos antes de actualizar.' : result.files.size ? 'Hay recursos para actualizar. Revisalos con nexo update.' : undefined }
  } catch (error) {
    if (error instanceof Error && error.message.includes('.prettierignore'))
      return { id, status: 'warn', message: 'No pudimos comprobar el bloque de Nexo en .prettierignore.',
        action: 'Revisá sus marcadores y la codificación del archivo. Después ejecutá nexo update.' }
    return { id, status: 'block', message: 'Recursos incompatibles o incompletos.', action: 'Revisá .nexo/managed.json y las rutas nativas.' }
  }
}

// Inspecciona cada área por separado para que un archivo inválido no oculte los demás problemas.
export async function diagnose(version: string, root = process.cwd(), verbose = false) {
  let project: Awaited<ReturnType<typeof readProject>>
  let initialization: 'initialized' | 'not-initialized' | 'invalid' = 'not-initialized'
  try { project = await readProject(root); if (project) initialization = 'initialized' }
  catch { initialization = 'invalid' }
  const { checks, engram } = await preflight(project?.config)

  if (project) {
    const { config } = project
    checks.push({ id: 'project.config', status: 'ok', message: 'Modo: ' + workModes.find(option => option.value === config.mode)?.label })
    try { checks.push(await contextCheck(root)) }
    catch { checks.push({ id: 'context.review', status: 'warn', message: 'Contexto ilegible.', action: 'Revisá el registro de discovery.' }) }
    for (const name of ['project', 'testing']) {
      const path = '.nexo/context/' + name + '.md'
      const exists = await localFile(root, path).then(Boolean, () => false)
      checks.push({ id: 'context.' + name, status: exists ? 'ok' : 'warn', message: path + (exists ? ' disponible' : ' ausente o ilegible'),
        action: exists ? undefined : 'Revisá los documentos de contexto del proyecto.' })
    }
    try {
      if (await hostPreferences(root)) {
        checks.push({ id: 'hosts.preferences', status: 'ok', message: 'Preferencias operativas disponibles en .nexo/hosts/local.md.' })
      } else if ((await frameworkInventory(root, 'qa')).capabilities.some(row => row.capability === 'web' && row.status === 'detectado')) {
        checks.push({ id: 'hosts.preferences', status: 'warn', message: 'Detectamos pruebas web sin una preferencia de runner visible.',
          action: 'Definí el runner visible del equipo en .nexo/hosts/local.md (comando, proyecto y sesión) para validar frontend sin navegador nativo.' })
      }
    } catch { checks.push(unchecked('hosts.preferences', 'No pudimos comprobar las preferencias del host y las capacidades web.')) }
    checks.push(...jiraChecks(config), unchecked('integration.azure', config.integrations?.azure ? 'Azure seleccionado. Acceso remoto sin comprobar.' : 'Azure sin seleccionar.'))
    checks.push(await registration(root, config, engram.version), unchecked('memory.host', 'Verificá mem_current_project desde el asistente autorizado.'))
    checks.push(await inventoryCheck(root))
    try {
      const utilities = await utilityChecks(root)
      checks.push({ id: 'utilities.selection', status: 'ok', message: 'Utilidades bajo demanda: consultá nexo utilities for matrix, data, web o mobile.' }, ...utilities)
    } catch { checks.push({ id: 'utilities.selection', status: 'warn', message: 'Selección local de utilidades inválida.', action: 'Revisala con nexo setup.' }) }
    checks.push(await resourceCheck(root, config, verbose))
  } else {
    const invalid = initialization === 'invalid'
    checks.push({ id: 'project.config', status: invalid ? 'block' : 'warn', message: invalid ? 'Configuración de proyecto inválida.' : 'Todavía no inicializaste Nexo en este proyecto.',
      action: invalid ? 'Revisá .nexo/config.yaml.' : 'Ejecutá nexo init para comenzar.' })
    for (const id of ['context.review', 'context.project', 'context.testing', 'memory.registration', 'memory.host', 'integration.jira', 'integration.azure', 'repos.inventory', 'utilities.selection', 'resources.managed'])
      checks.push(unchecked(id, 'Pendiente de una configuración de proyecto válida.'))
  }
  checks.push(unchecked('hosts.authentication', 'Autenticación de asistentes sin comprobar.'))
  const status = checks.some(c => c.status === 'block') ? 'blocked' : checks.some(c => c.status === 'warn' && c.action) ? 'needs-action' : 'ok'
  return { schemaVersion: 1, nexoVersion: version, status, initialization, checks }
}

// Formatea el mismo diagnóstico para la terminal o para un consumidor de JSON.
export async function doctor(version: string, verbose = false, json = false) {
  const report = await diagnose(version, process.cwd(), verbose)
  if (json) return JSON.stringify(report, null, 2)
  return ['Nexo ' + version, ...report.checks.filter(c => report.initialization === 'initialized' || c.status !== 'not-checked' || ['seed.catalog', 'hosts.authentication'].includes(c.id))
    .map(c => [c.message, c.action].filter(Boolean).join(' '))].join('\n')
}
