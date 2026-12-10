import { kinds, states } from './progress.js'
import { conclusions, findingKinds, severity } from './report.js'
import { accessStates, executionSource, executionStatuses, skippedStatus } from './validation.js'
import { draftFields, issueKinds, releaseChecks } from './issues.js'

interface Schema {
  required: string[]
  optional: string[]
  enums: Record<string, unknown>
  rules: string[]
  example: Record<string, unknown>
}

const revision = '<revision vigente>'
const scenario = { revision, id: 'C-01' }
const criterion = 'AC-1'
const design = {
  required: ['revision', 'id', 'criterion', 'data', 'steps', 'technique'],
  optional: ['expected', 'question', 'layer', 'risk'], enums: {},
  rules: ['Indicá exactamente uno entre expected y question. Incluí al menos un paso.',
    'Usá un ID de criterio vigente o justificá el vínculo con risk.'],
  example: { ...scenario, id: 'C-02', criterion, expected: 'Muestra el total.', data: 'Pedido local', steps: ['Consultar el pedido'], technique: 'Partición de equivalencia' }
}
const execution = { environment: 'qa', source: executionSource, authorizedTestEnvironment: true, tool: 'runner local' }
const observed = { status: 'FAIL', observed: 'Total vacío.', evidence: 'evidencias/total.txt' }

export const schemas: Record<string, Schema> = {
  'work record': {
    required: ['revision', 'id', 'kind', 'state', 'detail', 'source', 'next'], optional: ['functional_rules_reviewed', 'confirmed'], enums: { kind: kinds, state: states },
    rules: ['Usá un id que cumpla /^[\\w.-]{1,80}$/. Conservá su kind y elegí un state de ese tipo.', 'detail, source y next admiten hasta 800 caracteres cada uno.',
      'Al finalizar la auditoría registrá functional-audit, kind actividad, state completa. Solo tras confirmar la revisión completa con el QA y guardar todos los cambios aprobados en Engram (o confirmar que no hay cambios), registrá individualmente id functional-rules-review, kind aprendizaje, state aprobada, functional_rules_reviewed: true y confirmed: true.'],
    example: { revision, id: 'Q-01', kind: 'pregunta', state: 'abierta', detail: 'Confirmar el total.', source: criterion, next: 'Consultar al QA.' }
  },
  'audit finding': {
    required: ['revision', 'id', 'kind', 'criterion', 'detail', 'source'], optional: ['conclusion', 'severity', 'impact', 'action', 'caseId'],
    enums: { kind: findingKinds, conclusion: conclusions, severity },
    rules: ['Textos de hasta 800 caracteres. Para criterio, indicá un ID vigente y conclusion.',
      'Para los demás tipos, incluí severity, impact y action. Para observado, vinculá caseId al último intento FAIL.'],
    example: { revision, id: 'H-01', kind: 'observado', criterion, detail: observed.observed, source: observed.evidence, severity: 'media', impact: 'Impide revisar el cobro.', action: 'Revisar el cálculo.', caseId: scenario.id }
  },
  'validate plan': {
    required: ['revision', 'id', 'criterion', 'expected'], optional: ['preparation'], enums: {}, rules: ['Elegí un ID nuevo para esta revisión.'],
    example: { ...scenario, criterion, expected: 'Muestra el total.' }
  },
  'validate design': { ...design, rules: [...design.rules, 'Elegí un ID nuevo.'] },
  'validate revise': { ...design, rules: [...design.rules, 'Conservá el ID. La versión anterior y sus intentos pasan a history. El caso revisado comienza sin intentos.'] },
  'validate observe': {
    required: ['revision', 'id', 'status', 'environment', 'tool', 'observed', 'evidence', 'authorizedTestEnvironment', 'source'], optional: ['deployedVersion'],
    enums: { status: executionStatuses, source: [executionSource], authorizedTestEnvironment: [true] },
    rules: ['Confirmá el esperado de cualquier pregunta abierta y verificá el ambiente de pruebas autorizado antes de ejecutar.'],
    example: { ...scenario, ...execution, ...observed }
  },
  'validate block': {
    required: ['revision', 'id', 'reason'], optional: [], enums: {}, rules: ['Indicá el motivo del bloqueo del caso vigente.'],
    example: { ...scenario, reason: 'Falta confirmar el acceso de prueba.' }
  },
  'validate preflight': {
    required: ['revision', 'id', 'environment', 'authorizedTestEnvironment', 'scopeConfirmed', 'available'],
    optional: ['channel', 'url', 'connected', 'loginRequired', 'sessionReady', 'roleRequired', 'roleConfirmed', 'accessState', 'deployedVersion', 'requiredVariables', 'configurationNeed', 'envFile', 'envFileConfirmed'],
    enums: { accessState: accessStates, authorizedTestEnvironment: [true], scopeConfirmed: [true], available: [true] },
    rules: ['Confirmá el esperado, los permisos, la ventana y la disponibilidad del ambiente.',
      'Para channel browser indicá URL de prueba, connected y loginRequired. Si requiere login o rol, confirmá sessionReady o roleConfirmed según corresponda.'],
    example: { ...scenario, environment: 'qa', authorizedTestEnvironment: true, scopeConfirmed: true, available: true, channel: 'browser', url: 'https://qa.example.invalid', connected: true, loginRequired: false }
  },
  'validate import': {
    required: ['revision', 'environment', 'source', 'authorizedTestEnvironment', 'tool', 'cases'], optional: ['runId'],
    enums: { 'cases[].status': [...executionStatuses, skippedStatus], source: [executionSource], authorizedTestEnvironment: [true] },
    rules: ['Registrá en lote resultados del mismo reporter. Usá IDs vigentes sin repetir e incluí observed y evidence para PASS y FAIL. skipped omite el intento.'],
    example: { revision, ...execution, runId: 'corrida-1', cases: [{ id: scenario.id, ...observed }, { id: 'C-02', status: skippedStatus }] }
  },
  'validate select': {
    required: ['revision', 'id', 'selected'], optional: [], enums: { selected: [true, false] },
    rules: ['En Seed o Adopt, registrá la elección del QA para automatizar el caso.'], example: { ...scenario, selected: true }
  },
  'validate link': {
    required: ['revision', 'id', 'automation'], optional: [], enums: {},
    rules: ['Seleccioná primero el caso para automatización en Seed o Adopt.'], example: { ...scenario, automation: 'tests/total.spec.ts' }
  },
  'issue draft': {
    required: ['revision', ...draftFields], optional: ['caseId'], enums: { kind: issueKinds },
    rules: ['Usá la historia de la instancia Jira configurada y textos de hasta 2000 caracteres.',
      'Para un defecto observado, indicá un caseId con FAIL. Se infiere cuando hay un único caso fallido.'],
    example: { revision, title: 'Total vacío', description: 'Falta el total del pedido.', steps: 'Consultar el pedido.', expected: 'Un importe visible.', observed: observed.observed, impact: 'Impide revisar el cobro.', kind: 'defecto observado', type: 'Bug', linkType: 'relates to', caseId: scenario.id }
  },
  'issue release': {
    required: ['approval'], optional: [...releaseChecks, 'reviewedKeys'], enums: {},
    rules: ['Usá el hash del borrador vigente revisado por el QA. Para enviar, confirmá aprobación explícita, revisión de duplicados y permiso para crear y vincular.'],
    example: { approval: '<approval del borrador>', approved: false, duplicatesReviewed: false, canCreateAndLink: false }
  }
}

export function schemaCommand(args: string[]) {
  if (!args.length) return JSON.stringify(Object.keys(schemas), null, 2)
  const action = args.join(' ')
  if (args.length !== 2 || !Object.hasOwn(schemas, action)) throw new Error('Consultá nexo schema para ver las acciones disponibles.')
  return JSON.stringify(schemas[action], null, 2)
}
