import { readInput } from './json-input.js'
export { readInput } from './json-input.js'
import { sanitized } from './environment.js'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { terminalWizard, type Wizard } from './wizard.js'
import { readProjectJira } from './jira-auth.js'
import { chooseJira, type Jira } from './jira.js'
import { readProject, type ProjectConfig } from './project.js'

// Configura solo los orígenes elegidos y mantiene la lectura local.
export async function chooseIntegrations(current?: ProjectConfig['integrations'], ui: Wizard = terminalWizard) {
  const choices = await ui.multiselect({ message: '¿Qué integraciones querés usar? Siempre podés leer Markdown local.', required: false,
    initialValues: Object.keys(current ?? {}).filter(k => ['jira','azure'].includes(k)),
    options: [{ value: 'jira', label: 'Jira Cloud' }, { value: 'azure', label: 'Azure DevOps' }] })
  const integrations: { local: true; engram?: true; jira?: Jira; azure?: { organization: string; project: string } } = { local: true }
  if (choices.includes('jira')) integrations.jira = await chooseJira(ui, current?.jira?.instance ? current.jira : undefined)
  if (choices.includes('azure')) {
    const organization = await ui.text({ defaultValue: current?.azure?.organization, message: '¿Cómo se llama tu organización en Azure DevOps?' })
    const project = await ui.text({ defaultValue: current?.azure?.project, message: '¿Cómo se llama tu proyecto en Azure DevOps?' })
    if (![organization, project].every(v => /^[\p{L}\d][\p{L}\d ._-]{0,127}$/u.test(v)))
      throw new Error('Nombre de organización o proyecto inválido.')
    integrations.azure = { organization, project }
  }
  return integrations
}

export interface Story {
  origin: string
  id?: string
  title?: string
  description?: string
  criteria?: string[]
  criterionIds?: string[]
  metadata?: Record<string, unknown>
  comments?: { id: string; body: string }[]
  url?: string
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function richText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  const node = record(value)
  if (node.type === 'hardBreak') return '\n'
  if (typeof node.text === 'string') {
    const mark = Array.isArray(node.marks) && node.marks.find(m => m.type === 'link')
    return mark && typeof mark.attrs?.href === 'string' ? '[' + node.text + '](' + safeLink(mark.attrs.href) + ')' : node.text
  }
  if (node.type === 'inlineCard') return safeLink(record(node.attrs).url)
  if (!Array.isArray(node.content)) return
  const children = node.content.map(richText).filter((v): v is string => v !== undefined)
  if (node.type === 'heading') return '#'.repeat(Math.max(1,Math.min(6,Number(record(node.attrs).level) || 2))) + ' ' + children.join('')
  if (node.type === 'bulletList' || node.type === 'orderedList') return children.map((s,i) =>
    (node.type === 'bulletList' ? '- ' : (i + 1) + '. ') + s.replaceAll('\n','\n  ')).join('\n')
  return children.join(node.type === 'paragraph' ? '' : '\n') || undefined
}

function safeLink(input: unknown) {
  if (typeof input !== 'string' || !URL.canParse(input)) return ''
  const url = new URL(input)
  return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.origin + url.pathname : ''
}

function criterionList(text?: string) {
  return text?.split(/\r?\n/).map(s => s.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim()).filter(Boolean)
}

// Distingue criterios repetidos y mantiene IDs estables para el mismo texto.
export function criterionIds(criteria?: string[]) {
  const occurrences = new Map<string,number>()
  return criteria?.map(c => {
    const id = 'AC-' + createHash('sha256').update(c).digest('hex').slice(0,12)
    const count = (occurrences.get(id) ?? 0) + 1
    occurrences.set(id,count)
    return count === 1 ? id : id + '-' + count
  })
}

export const jiraKey = /^[A-Z][A-Z0-9_]*-[1-9]\d*$/

// Las asociaciones técnicas proceden solo de las subtareas directas del snapshot de Jira.
export function directSubtasks(story: Story) {
  const raw = story.origin === 'jira' ? story.metadata?.subtasks : undefined
  const keys = new Set<string>()
  let complete = Array.isArray(raw) && !story.metadata?.incompleteSubtasks
  for (const key of Array.isArray(raw) ? raw : []) {
    if (typeof key === 'string' && jiraKey.test(key)) {
      if (key !== story.id) keys.add(key)
    } else complete = false
  }
  return { keys, complete }
}

function jiraDetails(fields: Record<string, unknown>, data: Record<string,unknown>) {
  const development = record(fields.development)
  const reviews = [data.remoteLinks,fields.remotelinks,development.pullRequests,development.mergeRequests].flatMap(items =>
    Array.isArray(items) ? items.map(item => safeLink(item?.object?.url ?? item?.url)) : [])
    .filter(url => /\/(pull|pull-requests|merge_requests)\/\d+/.test(url))
  const issues = (items: unknown) => Array.isArray(items) ? items.map(i => i?.key).filter(k => typeof k === 'string') : undefined
  const metadata = {
    reviews: reviews.length ? [...new Set(reviews)] : undefined,
    status: record(fields.status).name, parent: record(fields.parent).key, subtasks: issues(fields.subtasks),
    incompleteSubtasks: Array.isArray(fields.subtasks) && fields.subtasks.some(item => typeof item?.key !== 'string') || undefined,
    components: Array.isArray(fields.components) ? fields.components.map(c => record(c).name).filter(v => typeof v === 'string') : undefined,
    labels: Array.isArray(fields.labels) ? fields.labels.filter(v => typeof v === 'string') : undefined,
    links: Array.isArray(fields.issuelinks) ? fields.issuelinks.map(l => ({ key: (l.inwardIssue ?? l.outwardIssue)?.key,
      relation: l.inwardIssue ? l.type?.inward : l.type?.outward })).filter(l => typeof l.key === 'string') : undefined
  }
  const items = record(fields.comment).comments
  const comments = Array.isArray(items) ? items.slice(-20).map(c => ({ id: String(c.id), body: richText(c.body)?.slice(0,2000) ?? '' })).filter(c => c.body) : undefined
  return { metadata: Object.fromEntries(Object.entries(metadata).filter(([,v]) => v !== undefined)), comments }
}

function jiraCriteriaKey(names: unknown) {
  return Object.entries(record(names)).find(([, name]) =>
    typeof name === 'string' && /^(acceptance criteria|criterios de aceptación)$/i.test(name))?.[0] ?? 'Acceptance Criteria'
}

// Selecciona los campos originales necesarios para rastrear una revisión.
export function storyFields(origin: 'jira' | 'azure', raw: unknown) {
  const data = record(raw)
  const fields = record(data.fields)
  const criteria = origin === 'jira' ? jiraCriteriaKey(data.names) : 'Microsoft.VSTS.Common.AcceptanceCriteria'
  const keys = origin === 'jira' ? ['summary', 'description', 'updated', criteria] :
    ['System.Title', 'System.Description', 'System.TeamProject', 'System.ChangedDate', criteria]
  return Object.fromEntries(keys.filter(k => Object.hasOwn(fields, k)).map(k => [k, fields[k]]))
}

// Normaliza la historia de Jira o Azure y conserva sus criterios y procedencia.
export function remoteStory(origin: 'jira' | 'azure', raw: unknown): Story {
  const data = record(raw)
  const status = Number(data.status ?? data.statusCode)
  if (status === 401) throw new Error('Falta autenticación válida. Revisá la sesión y el consentimiento de la integración configurada en el asistente.')
  if (status === 403) throw new Error('Acceso denegado. Revisá la cuenta y permisos en el asistente.')
  if (status === 404) throw new Error('Historia inexistente o no visible para esta cuenta. Revisá el identificador y los permisos.')
  if (status === 429 || status >= 500) throw new Error('La integración no pudo completar la lectura. Revisá su disponibilidad y reintentá la misma historia.')
  const jira = origin === 'jira'
  const fields = record(data.fields)
  const id = jira ? data.key : data.id
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('Respuesta sin identificador de historia. Revisá el resultado de la integración configurada antes de continuar.')
  const criteria = richText(fields[jira ? jiraCriteriaKey(data.names) : 'Microsoft.VSTS.Common.AcceptanceCriteria'])
  const description = richText(fields[jira ? 'description' : 'System.Description'])
  const section = description?.split(/^(?:#{1,6}\s+)?(?:criterios de aceptaci[oó]n|acceptance criteria)\s*:?\s*$/im)[1]?.split(/^#{1,6}\s/m)[0]
  const list = criterionList(criteria || section)
  return { origin, id: String(id), ...(jira ? jiraDetails(fields,data) : {}), title: richText(fields[jira ? 'summary' : 'System.Title']),
    description,
    criteria: list, criterionIds: criterionIds(list), url: richText(jira ? data.url ?? data.webUrl ?? data.self : data.url) }
}

// Reconoce la clave y los criterios del archivo local.
export function markdownStory(origin: string, markdown: string): Story {
  const title = /^# (.+)$/m.exec(markdown)?.[1]
  const sections = markdown.replace(/^# .+$/m, '').split(/^## Criterios de aceptación\s*$/im)
  const criteria = sections[1]?.split(/^## /m)[0].split(/\r?\n/).map(s => s.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean)
  const filename = origin.split('/').at(-1)
  const id = filename?.match(/^([A-Z][A-Z0-9_]*-[1-9]\d*)\.md$/)?.[1]
  return { origin, id, title, description: sections[0].trim() || undefined, criteria, criterionIds: criterionIds(criteria) }
}

// Lee la fuente indicada y filtra los datos privados antes de devolver la historia.
export async function storyCommand(args: string[]) {
  const [provider, file, reason] = args
  const output = async (story:Story) => JSON.stringify(await sanitized(process.cwd(),story),null,2)
  if (provider === 'jira' && file && args.length <= 3) {
    const jira = (await readProject(process.cwd()))?.config.integrations?.jira
    if (!jira?.instance) throw new Error('Configurá Jira con nexo jira configure.')
    return output(remoteStory('jira',await readProjectJira(process.cwd(), jira, file, reason)))
  }
  if (provider === 'local' && args.length === 2) {
    if (!file.toLowerCase().endsWith('.md')) throw new Error('Elegí un archivo Markdown de historia (.md).')
    return output(markdownStory(file, await readFile(file, 'utf8')))
  }
  if ((provider !== 'jira' && provider !== 'azure') || args.length !== 1 || process.stdin.isTTY)
    throw new Error('Uso: nexo story local <archivo.md> o nexo story jira|azure con JSON por entrada estándar.')
  return output(remoteStory(provider,await readInput()))
}
