import { applyPlan } from './install.js'
import { localFile } from './native.js'
import { readProject } from './project.js'
import { readInput } from './stories.js'
import { workContext } from './work.js'

interface Observation {
  status: 'PASS' | 'FAIL' | 'bloqueado'
  date: string
  environment?: string
  tool?: string
  deployedVersion?: string
  observed?: string
  evidence?: string
  reason?: string
}
interface Scenario {
  id: string; revision: string; criterion: string; expected: string; preparation?: string
  selected: boolean; attempts: Observation[]
}
function required(value: unknown, field: string) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Completá el campo ' + field + '.')
  return value.trim()
}

export async function validation(root: string, key: string, action?: string, input: Record<string, unknown> = {}) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  const { revision } = await workContext(root, key)
  const path = '.nexo/stories/' + key + '/validaciones.json'
  const raw = await localFile(root, path)
  const scenarios: Scenario[] = raw ? JSON.parse(raw.toString()) : []
  const current = scenarios.filter(s => s.revision === revision)
  if (!action) return { revision, path, previous: scenarios.length - current.length,
    cases: current.map(s => ({ ...s, status: s.attempts.at(-1)?.status ?? 'pendiente' })) }
  if (!input || input.revision !== revision) throw new Error('La revisión difiere. Consultá nexo validate IDENTIDAD y revisá el escenario.')
  const id = required(input.id, 'id')
  const scenario = current.find(s => s.id === id)
  if (action === 'plan') {
    if (scenario) throw new Error('Ya hay un escenario con ese ID en esta revisión.')
    scenarios.push({ id, revision, criterion: required(input.criterion, 'criterion'), expected: required(input.expected, 'expected'),
      preparation: input.preparation === undefined ? undefined : required(input.preparation, 'preparation'), selected: false, attempts: [] })
  } else {
    if (!scenario) throw new Error('Primero registrá el escenario para esta revisión.')
    if (action === 'select') {
      if (project.config.mode === 'libre') throw new Error('Este proyecto usa QA funcional. Podés conservar los resultados y casos.')
      if (typeof input.selected !== 'boolean') throw new Error('Indicá selected como true o false según la elección del QA.')
      scenario.selected = input.selected
    } else if (action === 'block') {
      scenario.attempts.push({ status: 'bloqueado', reason: required(input.reason, 'reason'), date: new Date().toISOString() })
    } else if (action === 'observe') {
      if (input.authorizedTestEnvironment !== true || input.source !== 'execution' || !['PASS', 'FAIL'].includes(String(input.status)))
        throw new Error('Para registrar PASS o FAIL necesitás una ejecución observada en un ambiente de prueba autorizado.')
      scenario.attempts.push({ status: input.status as 'PASS' | 'FAIL', date: new Date().toISOString(),
        environment: required(input.environment, 'environment'), tool: required(input.tool, 'tool'),
        observed: required(input.observed, 'observed'), evidence: required(input.evidence, 'evidence'),
        deployedVersion: input.deployedVersion === undefined ? undefined : required(input.deployedVersion, 'deployedVersion') })
    } else throw new Error('Usá plan, observe, block o select.')
  }
  await applyPlan(root, new Map([[path, JSON.stringify(scenarios, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
  return { revision, id, path }
}

export async function validationCommand(args: string[], root = process.cwd()) {
  const [key, action] = args
  if (!key || args.length > 2 || action && !['plan', 'observe', 'block', 'select'].includes(action))
    throw new Error('Usá nexo validate IDENTIDAD [plan|observe|block|select]. Para cambios, pasá el JSON por stdin.')
  return JSON.stringify(await validation(root, key, action, action ? await readInput() : {}), null, 2)
}
