import { applyInputs, type Input, type MutationInput } from './json-input.js'
import { applyPlan } from './install.js'
import { localFile } from './local-files.js'
import { workContext } from './work.js'
import { validation } from './validation.js'
import { readProject } from './project.js'
import { sanitized } from './environment.js'
import { redact } from './redact.js'

export const findingKinds = ['criterio', 'observado', 'código', 'hipótesis']
export const severity = ['crítica', 'alta', 'media', 'baja']
export const conclusions = ['Cumple', 'No cumple', 'Indeterminado']
interface Finding { id: string; kind: string; criterion: string; conclusion?: string; severity?: string; impact?: string; action?: string; caseId?: string; detail: string; source: string; revision: string }
async function reportData(root: string, key: string) {
  const context = await workContext(root, key)
  const dir = '.nexo/stories/' + context.key + '/'
  const path = dir + 'hallazgos.json'
  const raw = await localFile(root, path)
  const all: Finding[] = raw ? JSON.parse(raw.toString()) : []
  const cases = (await validation(root, context.key)).cases ?? []
  const story = JSON.parse((await localFile(root, context.references[0]))!.toString()).story
  return { context, dir, path, raw, all, cases, story }
}

function applyFinding(data: Awaited<ReturnType<typeof reportData>>, input: Input) {
  const { context, all, cases, story } = data
  const field = (k: string) => {
    const s = input[k]
    if (typeof s !== 'string' || !s.trim() || s.length > 800) throw new Error('Revisá el campo ' + k + ' del hallazgo.')
    return redact(s.trim())
  }
  if (input.revision !== context.revision) throw new Error('Revisá la revisión vigente antes de registrar la conclusión.')
  const result: Finding = { revision: context.revision, id: field('id'), kind: field('kind'), criterion: field('criterion'), detail: field('detail'), source: field('source') }
  if (result.kind === 'criterio') {
    result.conclusion = field('conclusion')
    if (!conclusions.includes(result.conclusion) || story.criterionIds?.length && !story.criterionIds.includes(result.criterion)) throw new Error('Indicá la conclusión de código para un criterio vigente.')
  } else {
    if (!findingKinds.includes(result.kind)) throw new Error('Indicá el origen del hallazgo.')
    if (result.kind === 'observado') {
      result.caseId = field('caseId')
      if (!cases.some(c => c.id === result.caseId && c.status === 'FAIL')) throw new Error('Vinculá el defecto observado a un caso con ejecución FAIL.')
    }
    result.severity = field('severity')
    if (!severity.includes(result.severity)) throw new Error('Indicá criticidad crítica, alta, media o baja.')
    result.impact = field('impact')
    result.action = field('action')
  }
  const index = all.findIndex(f => f.revision === result.revision && (f.id === result.id || result.kind === 'criterio' && f.kind === 'criterio' && f.criterion === result.criterion))
  if (index >= 0) all[index] = result
  else all.push(result)
  return result
}

export async function saveFinding(root: string, key: string, input: MutationInput) {
  const data = await reportData(root, key)
  const saved = await applyInputs(await sanitized(root, input), row => applyFinding(data, row))
  const { all, path, raw, context } = data
  await applyPlan(root, new Map([[path, JSON.stringify(all, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
  const findings = all.filter(f => f.revision === context.revision && f.kind !== 'criterio').length
  if (Array.isArray(input)) return { saved: saved.map(f => f.id), findings }
  const result = saved[0]
  return { saved: result.id, kind: result.kind, severity: result.severity, conclusion: result.conclusion, findings }
}

// Conserva una fila por resultado aunque el texto contenga separadores o saltos.
function table(headers: string[], rows: string[][]) {
  const cell = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('|', '\\|').replace(/\r?\n/g, ' ')
  const row = (values: string[]) => '| ' + values.map(cell).join(' | ') + ' |'
  return [row(headers), row(headers.map(() => '---')), ...rows.map(row)].join('\n')
}

// Reúne hallazgos y resultados observados para la revisión vigente.
export async function auditReport(root: string, key: string, input?: Record<string, unknown>) {
  if (input) await saveFinding(root, key, input)
  const { context, dir, all, cases, story } = await reportData(root, key)
  const current = all.filter(f => f.revision === context.revision)
  const criteria = current.filter(f => f.kind === 'criterio')
  const findings = current.filter(f => f.kind !== 'criterio').sort((a, b) => severity.indexOf(a.severity!) - severity.indexOf(b.severity!))
  const executed = cases.flatMap(c => {
    const run = [...c.attempts].reverse().find(a => a.status === 'PASS' || a.status === 'FAIL')
    return run ? [{ id: c.id, expected: c.expected, status: run.status, run }] : []
  })
  const blocked = cases.filter(c => c.status === 'bloqueado')
  const pending = cases.filter(c => c.status === 'pendiente')
  const lines = [(story.id ?? story.title ?? 'Historia') + ' · ' + executed.length + ' de ' + cases.length + ' casos ejecutados.']
  if (context.subtaskChange) {
    const { added, removed } = context.subtaskChange
    if (added.length) lines.push('Subtareas incorporadas · ' + added.join(', '))
    if (removed.length) lines.push('Subtareas retiradas · ' + removed.join(', '))
    lines.push('Contrastá los resultados registrados con los cambios técnicos del alcance vigente.')
  }
  if (context.stageRecord) lines.push('Etapa de validación ' + context.stage + '.')
  const ids: string[] = story.criterionIds ?? []
  for (const [i, id] of ids.entries()) lines.push(story.criteria[i] + ' — ' + (criteria.find(f => f.criterion === id)?.conclusion ?? 'Indeterminado'))
  for (const c of criteria.filter(c => !ids.includes(c.criterion))) lines.push(c.criterion + ' — ' + c.conclusion)
  lines.push('', '## Casos ejecutados', '')
  if (executed.length) lines.push(table(['ID', 'Resultado', 'Esperado', 'Observado', 'Ambiente'], executed.map(c =>
    [c.id, c.status, c.expected, c.run.observed ?? '', c.run.environment ?? ''])))
  else lines.push('No hay casos ejecutados.')
  lines.push('')
  const progress = context.progress
  if ('current' in progress) {
    for (const item of progress.current.filter(p => ['abierto', 'abierta'].includes(p.state)))
      lines.push(item.detail + ' ' + item.next)
  }
  if (pending.length) lines.push('Pendientes · ' + pending.map(c => c.id).join(', '))
  for (const c of blocked) lines.push('Bloqueado · ' + c.id + ' · ' + c.attempts.at(-1)?.reason)
  lines.push('', '## Hallazgos', '')
  if (findings.length) lines.push(table(['ID', 'Criticidad', 'Tipo', 'Hallazgo', 'Impacto', 'Acción sugerida'], findings.map(f =>
    [f.id, f.severity ?? '', f.kind, f.detail, f.impact ?? '', f.action ?? ''])))
  else lines.push('No se registraron hallazgos.')
  lines.push('')
  if (executed.some(c => c.status === 'FAIL')) lines.push('Podés revalidar los fallos después de la corrección.')
  if (cases.length && (await readProject(root))?.config.mode !== 'libre') lines.push(executed.some(c => c.status === 'FAIL') ? 'Podés elegir casos para automatizar, incluidos los que reproducen un fallo.' : 'Podés elegir casos para automatizar.')
  if ([...pending, ...blocked].some(c => c.layer === 'frontend')) lines.push('¿Querés continuar con los casos de frontend en Chrome? Si la sesión carece de navegador nativo, podemos usar el runner visible del proyecto.')
  if (findings.length || executed.some(c => c.status === 'FAIL')) lines.push('Si querés reportar un hallazgo, revisemos el borrador del issue.')
  lines.push('Detalle local · ' + dir)
  return redact(lines.join('\n'))
}
