import { validation } from './validation.js'
import { acli, checkSession, readJira } from './jira.js'
import { applyPlan } from './install.js'
import { digest, localFile } from './local-files.js'
import { readProject } from './project.js'
import { workContext } from './work.js'
import { localRedactor } from './environment.js'
import { readInput } from './json-input.js'

export const draftFields = ['title', 'description', 'steps', 'expected', 'observed', 'impact', 'kind', 'type', 'linkType']
export const issueKinds = ['defecto observado', 'hallazgo de código sin ejecutar']
export const releaseChecks = ['approved', 'duplicatesReviewed', 'canCreateAndLink']

interface IssueResult { draft?: Record<string, string>; status?: string; approval?: string; key?: string; target?: string; pending?: string[] }

function checkIssueOptions(draft: Record<string, string>, project: string, story: string, reviewedKeys: unknown, run: typeof acli): IssueResult | undefined {
  const types = JSON.parse(run(['jira', 'workitem', 'link', 'type', '--json']))
  const options: { outward?: string }[] = Array.isArray(types) ? types : types.issueLinkTypes ?? []
  if (!options.some(t => t.outward === draft.linkType)) return { draft, status: 'borrador; falta el tipo de vínculo' }
  const terms = (draft.title as string).match(/[\p{L}\d]+/gu)?.slice(0, 8).join(' ')
  if (!terms || !/^[A-Z][A-Z0-9_]*$/.test(project)) throw new Error('Revisá el título y el proyecto del borrador.')
  const search = JSON.parse(run(['jira', 'workitem', 'search', '--jql', 'project = ' + project + ' AND summary ~ "' + terms + '"', '--fields', 'key,summary', '--limit', '20', '--json']))
  const candidates = Array.isArray(search) ? search : search.issues
  if (!Array.isArray(candidates)) throw new Error('No pudimos comprobar los posibles duplicados.')
  const reviewed = Array.isArray(reviewedKeys) ? reviewedKeys : []
  const pending = candidates.filter(c => c.key !== story && !reviewed.includes(c.key)).map(c => c.key)
  if (pending.length) return { draft, status: 'revisá posibles duplicados', pending }
}

// Comprueba revisión y permisos en cada paso del reporte vinculado.
export async function issueStep(root: string, key: string, action: string, input: Record<string, unknown>, run = acli): Promise<IssueResult> {
  const context = await workContext(root, key)
  const snapshot = JSON.parse((await localFile(root, context.references[0]))!.toString())
  const jira = (await readProject(root))?.config.integrations?.jira
  if (!jira?.instance || snapshot.identity[0] !== 'jira' || snapshot.identity[1] !== jira.instance) throw new Error('Elegí la historia de la instancia Jira configurada.')
  const story = String(snapshot.story.id)
  const dir = '.nexo/stories/' + context.key + '/issues/'
  if (action === 'draft') {
    if (input.revision !== context.revision) throw new Error('Actualizá la revisión del borrador.')
    const draft: Record<string, string> = { story, site: jira.instance, revision: context.revision }
    const clean = await localRedactor(root)
    for (const k of draftFields) {
      const value = input[k]
      if (typeof value !== 'string' || !value.trim() || value.length > 2000) throw new Error('Revisá ' + k + ' en el borrador.')
      draft[k] = clean(value.trim())
    }
    if (!issueKinds.includes(draft.kind)) throw new Error('Identificá el origen del hallazgo.')
    if (draft.kind === 'defecto observado') {
      const failures = (await validation(root, key)).cases?.filter(c => c.status === 'FAIL') ?? []
      const selected = input.caseId === undefined && failures.length === 1 ? failures[0] : failures.find(c => c.id === input.caseId)
      if (!selected) throw new Error('Indicá el caseId con la ejecución fallida que respalda el borrador.')
      draft.caseId = selected.id
    }
    const approval = digest(JSON.stringify(draft))
    const path = dir + approval + '.json'
    if (!await localFile(root, path)) await applyPlan(root, new Map([[path, JSON.stringify(draft, null, 2) + '\n']]))
    return { draft, approval }
  }
  const approval = input.approval
  if (typeof approval !== 'string' || !/^[a-f0-9]{64}$/.test(approval)) throw new Error('Indicá el borrador concreto revisado por el QA.')
  const raw = await localFile(root, dir + approval + '.json')
  const draft = raw && JSON.parse(raw.toString())
  if (!draft || draft.revision !== context.revision || digest(JSON.stringify(draft)) !== approval) throw new Error('El borrador cambió. Revisalo de nuevo.')
  const receipt = dir + approval + '-envio.json'
  const previous = await localFile(root, receipt)
  if (action === 'release') {
    if (!releaseChecks.every(field => input[field] === true)) return { draft, status: 'borrador' }
    if (previous) throw new Error('Ya se preparó este envío. Consultá Jira antes de volver a intentarlo.')
    if (jira.method === 'acli') {
      const account = checkSession(jira, run)
      const project = story.split('-')[0]
      try {
        const pending = checkIssueOptions(draft, project, story, input.reviewedKeys, run)
        if (pending) return pending
      } catch {
        return { draft, status: 'borrador; verificá los tipos de vínculo, acceso y búsqueda de duplicados' }
      }
      if (checkSession(jira, run) !== account) throw new Error('Cambió la sesión autorizada.')
      const reserved = JSON.stringify({ status: 'pendiente de verificación' })
      await applyPlan(root, new Map([[receipt, reserved]]))
      const description = [draft.kind, draft.description, 'Pasos · ' + draft.steps, 'Esperado · ' + draft.expected, 'Observado · ' + draft.observed, 'Impacto · ' + draft.impact, 'Historia · ' + story].join('\n')
      const created = JSON.parse(run(['jira', 'workitem', 'create', '--project', project, '--type', draft.type, '--summary', draft.title, '--description', description, '--json']))
      if (typeof created.key !== 'string' || !new RegExp('^' + project + '-[1-9]\\d*$').test(created.key) || created.key === story)
        throw new Error('Verificá en Jira si se creó el issue antes de reintentar.')
      const partial = { status: 'creado; vínculo pendiente', key: created.key, target: story }
      await applyPlan(root, new Map([[receipt, JSON.stringify(partial)]]), new Map([[receipt, reserved]]))
      try {
        if (checkSession(jira, run) !== account) return partial
        run(['jira', 'workitem', 'link', 'create', '--out', created.key, '--in', story, '--type', draft.linkType, '--yes'])
        const issue = readJira(jira, created.key, undefined, run)
        return await issueStep(root, key, 'verify', { approval, issue: { ...issue, self: issue.url } }, run)
      } catch { return partial }
    }
    await applyPlan(root, new Map([[receipt, JSON.stringify({ status: 'pendiente de verificación' })]]))
    return { draft, status: 'autorizado para el conector', target: story, approval }
  }
  if (action === 'verify' && previous) {
    const issue = input.issue as { key?: string; self?: string; fields?: { summary?: string; issuelinks?: { type?: { name?: string; outward?: string }; outwardIssue?: { key?: string } }[] } }
    const recorded = JSON.parse(previous.toString())
    if (recorded.key && recorded.key !== issue?.key) throw new Error('La clave difiere del envío registrado.')
    if (!issue?.key || !/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(issue.key) || issue.key === story || issue.key.split('-')[0] !== story.split('-')[0] ||
      !issue.self || !URL.canParse(issue.self) || new URL(issue.self).origin !== jira.instance || issue.fields?.summary !== draft.title ||
      !issue.fields?.issuelinks?.some(l => [l.type?.name, l.type?.outward].includes(draft.linkType) && l.outwardIssue?.key === story))
      throw new Error('Falta comprobar el nuevo issue y su vínculo en la instancia autorizada. Revisá el envío previo.')
    const result = { status: 'vínculo verificado', key: issue.key, target: story }
    await applyPlan(root, new Map([[receipt, JSON.stringify(result)]]), new Map([[receipt, previous]]))
    return result
  }
  throw new Error('Usá draft, release o verify para ese borrador.')
}

// Recibe el borrador o la confirmación para el paso de reporte solicitado.
export async function issueCommand(args: string[], root = process.cwd()) {
  if (args.length !== 2 || !['draft', 'release', 'verify'].includes(args[1])) throw new Error('Usá nexo issue CLAVE draft|release|verify con JSON por stdin.')
  return JSON.stringify(await issueStep(root, args[0], args[1], await readInput()), null, 2)
}
