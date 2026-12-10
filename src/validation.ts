import { checkBrowserAccess, checkEnvironment, sanitized } from './environment.js'
import { prepareVariables } from './env-preparation.js'
import { applyPlan } from './install.js'
import { localFile } from './local-files.js'
import { readProject } from './project.js'
import { applyInputs, readInput, readMutation, type Input, type MutationInput } from './json-input.js'
import { workContext } from './work.js'

export const executionStatuses = ['PASS', 'FAIL']
export const skippedStatus = 'skipped'
export const executionSource = 'execution'
export const accessStates = ['verificado', 'denegado']

interface Observation {
  status: 'PASS' | 'FAIL' | 'bloqueado'
  date: string
  environment?: string
  tool?: string
  deployedVersion?: string
  observed?: string
  evidence?: string
  reason?: string
  runId?: string
}
interface Scenario {
  id: string; revision: string; criterion: string; expected: string; preparation?: string
  layer?: string; technique?: string; data?: string; steps?: string[]; question?: string; risk?: string; automation?: string
  access?: { environment: string; state: string; date: string }
  history?: Omit<Scenario, 'history'>[]
  selected: boolean; attempts: Observation[]
}
function required(value: unknown, field: string) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Completá el campo ' + field + '.')
  return value.trim()
}

async function importObservations(root: string, current: Scenario[], input: Record<string, unknown>) {
  const environment = required(input.environment, 'environment')
  await checkEnvironment(root, environment)
  if (input.source !== executionSource || input.authorizedTestEnvironment !== true || !Array.isArray(input.cases) || !input.cases.length)
    throw new Error('Indicá los casos observados del reporter y el ambiente autorizado.')
  const tool = required(input.tool, 'tool')
  const seen = new Set<string>()
  for (const row of input.cases) {
    const scenario = current.find(c => c.id === row?.id)
    if (!scenario || seen.has(scenario.id)) throw new Error('El reporter contiene un ID desconocido o repetido.')
    seen.add(scenario.id)
    if (row.status === skippedStatus) continue
    if (scenario.question || !executionStatuses.includes(row.status)) throw new Error('Revisá los resultados y esperados del reporter.')
    const observed = required(row.observed, 'observed')
    const evidence = required(row.evidence, 'evidence')
    const runId = input.runId === undefined ? undefined : required(input.runId, 'runId')
    const prior = runId ? scenario.attempts.find(a => a.runId === runId) : scenario.attempts.at(-1)
    const same = prior && prior.evidence === evidence && prior.status === row.status && prior.observed === observed && prior.environment === environment && prior.tool === tool
    if (runId && prior && !same) throw new Error('El resultado difiere del registrado para el mismo runId.')
    if (!same) scenario.attempts.push({ status: row.status, date: new Date().toISOString(), environment, tool, observed, evidence, deployedVersion: 'desconocida', runId })
  }
}

function designCase(id: string, revision: string, criterionIds: string[] | undefined, input: Record<string, unknown>): Scenario {
  const criterion = required(input.criterion, 'criterion')
  if (criterionIds?.length && !criterionIds.includes(criterion) && !input.risk)
    throw new Error('Vinculá el caso con un ID de criterio original o un riesgo concreto.')
  const question = input.question === undefined ? undefined : required(input.question, 'question')
  if (question && input.expected) throw new Error('Resolvé la pregunta antes de confirmar el esperado.')
  if (!Array.isArray(input.steps) || !input.steps.length) throw new Error('Indicá los pasos para ejecutar el caso.')
  return {
    id, revision, criterion, question, expected: question ? '' : required(input.expected, 'expected'),
    layer: input.layer === undefined ? undefined : required(input.layer, 'layer'), data: required(input.data, 'data'), steps: input.steps.map(s => required(s, 'steps')), technique: required(input.technique, 'technique'),
    risk: input.risk === undefined ? undefined : required(input.risk, 'risk'), selected: false, attempts: []
  }
}

function renderMatrix(current: Scenario[]) {
  const cell = (s: string) => s.replaceAll('|', '\\|').replaceAll('\n', ' ')
  return ['| ID | Criterio | Técnica | Datos y pasos | Esperado | Estado |', '|---|---|---|---|---|---|',
      ...current.map(s => '| ' + [s.id, s.criterion, s.technique ?? '', [s.data, ...s.steps ?? []].filter(Boolean).join(' · '),
      s.expected || s.question || '', s.attempts.at(-1)?.status ?? (s.question ? 'pendiente de aclaración' : 'preparado')].map(cell).join(' | ') + ' |')].join('\n')
}

async function applyCase(root: string, mode: string, scenarios: Scenario[], revision: string, criterionIds: string[] | undefined, action: string, input: Input) {
  const id = required(input.id, 'id')
  const scenario = scenarios.find(s => s.revision === revision && s.id === id)
  if (action === 'design' || action === 'revise') {
    if (action === 'design' && scenario) throw new Error('El ID ya existe. Para ajustarlo usá revise.')
    if (action === 'revise' && !scenario) throw new Error('Revisá el ID del caso que querés ajustar.')
    const design = designCase(id, revision, criterionIds, input)
    if (scenario) {
      const { history = [], ...prior } = scenario
      scenarios[scenarios.indexOf(scenario)] = { ...design, history: [...history, prior] }
    } else scenarios.push(design)
  } else if (action === 'plan') {
    if (scenario) throw new Error('Ya hay un escenario con ese ID en esta revisión.')
    scenarios.push({
      id, revision, criterion: required(input.criterion, 'criterion'), expected: required(input.expected, 'expected'),
      preparation: input.preparation === undefined ? undefined : required(input.preparation, 'preparation'), selected: false, attempts: []
    })
  } else {
    if (!scenario) throw new Error('Primero registrá el escenario para esta revisión.')
    if (action === 'link') {
      if (mode === 'libre' || !scenario.selected) throw new Error('Elegí el caso para automatización antes de vincularlo.')
      scenario.automation = required(input.automation, 'automation')
    } else if (action === 'select') {
      if (mode === 'libre') throw new Error('Este proyecto usa QA funcional. Podés conservar los resultados y casos.')
      if (typeof input.selected !== 'boolean') throw new Error('Indicá selected como true o false según la elección del QA.')
      scenario.selected = input.selected
    } else if (action === 'block') {
      scenario.attempts.push({ status: 'bloqueado', reason: required(input.reason, 'reason'), date: new Date().toISOString() })
    } else if (action === 'observe') {
      if (scenario.question) throw new Error('Antes de ejecutar ' + id + ', confirmá el resultado esperado. ' + scenario.question)
      if (input.authorizedTestEnvironment !== true || input.source !== executionSource || !executionStatuses.includes(String(input.status)))
        throw new Error('Para registrar PASS o FAIL necesitás una ejecución observada en un ambiente de prueba autorizado.')
      await checkEnvironment(root, required(input.environment, 'environment'))
      scenario.attempts.push({
        status: input.status as 'PASS' | 'FAIL', date: new Date().toISOString(),
        environment: required(input.environment, 'environment'), tool: required(input.tool, 'tool'),
        observed: required(input.observed, 'observed'), evidence: required(input.evidence, 'evidence'),
        deployedVersion: input.deployedVersion === undefined ? 'desconocida' : required(input.deployedVersion, 'deployedVersion')
      })
    } else throw new Error('Usá plan, observe, block o select.')
  }
  return id
}

// Aplica la acción al caso de la revisión vigente y conserva el historial de resultados.
export async function validation(root: string, key: string, action?: string, input: MutationInput = {}) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  const context = await workContext(root, key)
  key = context.key
  const { revision } = context
  const path = '.nexo/stories/' + key + '/validaciones.json'
  const raw = await localFile(root, path)
  const scenarios: Scenario[] = raw ? JSON.parse(raw.toString()) : []
  const current = scenarios.filter(s => s.revision === revision)
  if (action === 'matrix') {
    return { matrix: renderMatrix(current) }
  }
  if (!action) return {
    revision, path, history: scenarios.filter(s => s.revision !== revision), previous: scenarios.length - current.length,
    cases: current.map(s => ({ ...s, status: s.attempts.at(-1)?.status ?? 'pendiente' }))
  }
  const persist = () => applyPlan(root, new Map([[path, JSON.stringify(scenarios, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
  function checkRevision(row: Input) {
    if (row.revision !== revision) throw new Error('La revisión difiere. Consultá nexo validate IDENTIDAD y revisá el escenario.')
  }
  if (action === 'import' || action === 'preflight') {
    if (Array.isArray(input)) throw new Error('Ingresá un objeto JSON por entrada estándar.')
    if (action === 'import') {
      const clean = await sanitized(root, input)
      checkRevision(clean)
      await importObservations(root, current, clean)
      await persist()
      return { revision, path }
    }
    checkRevision(input)
    const id = required(input.id, 'id')
    const scenario = current.find(s => s.id === id)
    if (!scenario) throw new Error('Primero registrá el escenario para esta revisión.')
    const environment = await checkEnvironment(root, required(input.environment, 'environment'))
    if (scenario.question || input.authorizedTestEnvironment !== true || input.scopeConfirmed !== true)
      throw new Error('Verificá el esperado y el permiso para este caso antes de ejecutarlo.')
    if (input.accessState !== undefined && !accessStates.includes(String(input.accessState)))
      throw new Error('Revisá el resultado observado de la comprobación de acceso.')
    const recordAccess = async (state: string) => {
      scenario.access = { environment: environment.name, state, date: new Date().toISOString() }
      await persist()
    }
    if (input.accessState === 'denegado') {
      await recordAccess('denegado')
      throw new Error('Acceso denegado. Registrá el bloqueo y retomá cuando se resuelva el permiso.')
    }
    const configuration = await prepareVariables(root, input)
    checkBrowserAccess({ ...input, url: input.url ?? configuration?.browserUrl })
    if (input.available !== true) throw new Error('Verificá la disponibilidad del ambiente antes de ejecutar el caso.')
    if (input.accessState === 'verificado') await recordAccess('verificado')
    return { revision, id, environment, configuration: configuration && { file: configuration.file, variables: configuration.variables }, access: input.accessState ?? 'sin verificar', deployedVersion: input.deployedVersion ?? 'desconocida' }
  }
  const criterionIds = action === 'design' || action === 'revise'
    ? JSON.parse((await localFile(root, context.references[0]))!.toString()).story.criterionIds : undefined
  const saved = await applyInputs(await sanitized(root, input), clean => {
    checkRevision(clean)
    return applyCase(root, project.config.mode, scenarios, revision, criterionIds, action, clean)
  })
  await persist()
  return { revision, id: saved.at(-1), path, ...(Array.isArray(input) ? { saved } : {}) }
}

// Valida la acción solicitada antes de interpretar la propuesta de stdin.
export async function validationCommand(args: string[], root = process.cwd()) {
  const [key, action, flag] = args
  if (args.length === 2 && key && action === '--latest') {
    const { revision, cases } = await validation(root, key)
    return JSON.stringify({ revision, cases: cases!.map(s => {
      const last = s.attempts.at(-1)
      return { id: s.id, criterion: s.criterion, ...(s.question ? { question: s.question } : { expected: s.expected }),
        status: s.status, last: last ? { status: last.status, date: last.date, environment: last.environment, observed: last.observed, evidence: last.evidence } : null,
        ...(s.history?.length ? { history: s.history.length } : {}) }
    }) }, null, 2)
  }
  const mutations = ['design', 'revise', 'link', 'plan', 'observe', 'block', 'select']
  const modifiesCase = mutations.includes(action)
  if (!key || args.length > 3 || flag && !(modifiesCase && flag === '--full') || action && !modifiesCase && !['preflight', 'import', 'matrix'].includes(action))
    throw new Error('Consultá nexo validate --help. Para registrar cambios, pasá el JSON por stdin.')
  if (action === 'matrix') return (await validation(root, key, action)).matrix!
  const input = modifiesCase ? await readMutation() : action ? await readInput() : {}
  const result = await validation(root, key, action, input)
  if ('saved' in result && result.saved) {
    if (flag !== '--full') return JSON.stringify({ saved: result.saved })
    return JSON.stringify({ revision: result.revision, id: result.id, path: result.path }, null, 2)
  }
  return JSON.stringify(result, null, 2)
}
