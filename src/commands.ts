import { setTimeout as delay } from 'node:timers/promises'
import { learningCommand } from './learnings.js'
import { issueCommand } from './issues.js'
import { hasDesktop, browserSetup } from './web-setup.js'
import { setup } from './setup.js'
import { confirmContext } from './context.js'
import { utilitiesCommand } from './utilities.js'
import { validationCommand } from './validation.js'
import { auditCommand } from './audit.js'
import { capabilitiesCommand } from './capabilities.js'
import { reposCommand } from './repos.js'
import { delegation } from './agents.js'
import { projectActivities } from './activities.js'
import { workCommand } from './work.js'
import { memoryCommand } from './memory.js'
import { jiraLogin } from './jira-auth.js'
import { chooseJira } from './jira.js'
import { editProject, version } from './project.js'
import { update } from './update.js'
import { configure } from './config.js'
import { doctor } from './doctor.js'
import { init } from './init.js'
import { storyCommand } from './stories.js'
import { resultsCommand } from './results.js'
import { helpLogo } from './logo.js'

import { schemaCommand } from './schemas.js'

export { version }

const help = `Uso: nexo <comando>
  init [--headless]   Preparar el proyecto
  setup [--headless]  Reconfigurar las secciones que elijas
  memory enable  Conectar o reparar la memoria local obligatoria
  jira configure | login [mcp-unavailable]  Configurar Jira o autenticar ACLI
  utilities [acción]  Consultar o habilitar utilidades complementarias
  schema [COMANDO ACCIÓN]  Consultar campos, reglas y ejemplos de entrada
  validate IDENTIDAD [acción]  Retomar casos y registrar ejecuciones observadas
  audit IDENTIDAD [REPO BASE CAMBIO]  Comparar cambios funcionales de una historia
  capabilities [refresh|repo ID]  Consultar capacidades y comandos existentes
  repos [inventory|add|configure|map|fetch]  Administrar raíces, componentes y referencias de validación
  doctor [--verbose] [--json]  Comprobar la instalación y detallar los recursos
  delegate ACTIVIDAD [IDENTIDAD [--repo ID ...]]  Preparar el contexto para el agente nativo
  activities [actividad]  Consultar actividades y recomendaciones del proyecto
  work       Iniciar o retomar una historia y consultar su contexto
  story      Leer Markdown o normalizar una respuesta de Jira/Azure
  learning confirm|retire|show|recall|migrate  Administrar las reglas aprobadas del proyecto
  issue CLAVE draft|release|verify  Preparar y verificar un issue vinculado con el asistente
  results    Normalizar un reporte JSON de Playwright
  update     Actualizar los recursos gestionados
  --help     Mostrar esta ayuda
  --version  Mostrar la versión`

// Interpreta los argumentos antes de entregar el control al comando elegido.
export async function run(args: string[]) {
  const [command, ...extra] = args
  if (extra.length === 1 && extra[0] === '--help') {
    if (command === 'configure') return configure()
    const line = help.split('\n').find(s => s.trimStart().split(/\s+/)[0] === command)
    const usage: Record<string, string> = {
      repos: 'repos [inventory] | repos add RAÍZ | repos configure [--stdin] | repos map [--stdin] | repos fetch ID...|--all [--next]. Confirmá la propuesta con --apply CONFIRMACIÓN.',
      work: 'work start CLAVE [--full] | work start local ARCHIVO.md [--full] | work resume CLAVE [--full] | work context CLAVE ACTIVIDAD | work story CLAVE [--full] | work progress CLAVE [--open] | work record CLAVE [--full]',
      audit: 'audit CLAVE [REPO auto|BASE CAMBIO | advance [--apply CONFIRMACIÓN] | pull REPO [CONFIRMACIÓN] | finding [--full] | summary]',
      validate: 'validate CLAVE [--latest | matrix | preflight | import] | validate CLAVE design|revise|plan|observe|block|select|link [--full]',
      activities: 'activities [ACTIVIDAD] [--json]', capabilities: 'capabilities [refresh | confirm [ID_REPO ...] | track RUTA | repo ID [track RUTA]]',
      utilities: 'utilities [for CAPACIDAD | enable ID | disable ID | matrix ARCHIVO | data SEMILLA CANTIDAD [LOCALE]]'
    }
    if (line && command) return 'Uso: nexo ' + (usage[command] ?? line.trimStart())
  }
  if (command === 'capabilities' && extra[0] === 'confirm') {
    if (extra.slice(1).some(id => !/^[a-f0-9]{64}$/.test(id))) throw new Error('Indicá solo los IDs de los repositorios relevados.')
    return confirmContext(process.cwd(), extra.slice(1))
  }
  if (command === 'schema') return schemaCommand(extra)
  if (command === 'learning') return learningCommand(extra)
  if (command === 'issue') return issueCommand(extra)
  if (command === 'utilities') return utilitiesCommand(extra)
  if (command === 'validate') return validationCommand(extra)
  if (command === 'audit') return auditCommand(extra)
  if (command === 'capabilities') return capabilitiesCommand(extra)
  if (command === 'repos') return reposCommand(extra)
  if (command === 'memory' && extra.length === 1) return memoryCommand(extra[0])
  if (command === 'jira' && (extra.join(' ') === 'login' || extra.join(' ') === 'login mcp-unavailable')) {
    await jiraLogin(process.cwd(), extra[1])
    return 'Cuenta y sitio de ACLI verificados. Retomá la misma historia.'
  }
  if (command === 'jira' && extra.join(' ') === 'configure') {
    await editProject(async config => { config.integrations = { ...config.integrations, jira: await chooseJira() } })
    return 'Guardamos la configuración de Jira.'
  }
  if (command === 'delegate') return delegation(extra)
  if (command === 'activities') {
    const args = extra.filter(s => s !== '--json')
    if (args.length > 1) throw new Error('Usá nexo activities [actividad] [--json].')
    const data = await projectActivities(args[0])
    if (!process.stdout.isTTY || extra.includes('--json')) return JSON.stringify(data, null, 2)
    return data.activities.map((a) => a.id + ' · ' + a.name).join('\n') + '\nUtilidades bajo demanda: nexo utilities for matrix|data|web|mobile.'
  }
  if (command === 'work') return workCommand(extra)
  if (command === 'story') return storyCommand(extra)
  if (command === 'results' && extra.length === 1) return resultsCommand(extra[0])
  if (command === 'doctor' && extra.every(flag => flag === '--verbose' || flag === '--json') && new Set(extra).size === extra.length)
    return doctor(version, extra.includes('--verbose'), extra.includes('--json'))
  if ((command === 'init' || command === 'setup') && (!extra.length || extra.join(' ') === '--headless')) {
    if (command === 'init') {
      const logo = helpLogo()
      if (logo) {
        console.log(logo)
        await delay(3000)
      }
    }
    const flow = command === 'init' ? init : setup
    return !extra.length && hasDesktop() ? browserSetup(command, ui => flow(process.cwd(), ui)) : flow()
  }
  if (extra.length) throw new Error('Argumentos inesperados. Consultá nexo --help.')
  switch (command) {
    case undefined:
    case '--help': {
      const logo = helpLogo()
      return logo ? logo + '\n\n' + help : help
    }
    case '--version': return version
    case 'configure': return configure()
    case 'update': return update()
    default: throw new Error('Comando desconocido. Consultá nexo --help.')
  }
}
