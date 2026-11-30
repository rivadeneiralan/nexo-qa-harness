import { readFile } from 'node:fs/promises'
import { multiselect, text } from '@clack/prompts'
import { chooseJira, readJira, type Jira } from './jira.js'
import { readProject } from './project.js'
import { answer } from './ui.js'

export async function chooseIntegrations() {
  const choices = answer(await multiselect({ message: '¿Qué integraciones querés usar? Siempre podés leer Markdown local.', required: false,
    options: [{ value: 'jira', label: 'Jira Cloud' }, { value: 'azure', label: 'Azure DevOps' }, { value: 'engram', label: 'Memoria local con Engram' }] }))
  const integrations: { local: true; engram?: true; jira?: Jira; azure?: { organization: string; project: string } } = { local: true }
  if (choices.includes('engram')) integrations.engram = true
  if (choices.includes('jira')) integrations.jira = await chooseJira()
  if (choices.includes('azure')) {
    const organization = answer(await text({ message: '¿Cómo se llama tu organización en Azure DevOps?' }))
    const project = answer(await text({ message: '¿Cómo se llama tu proyecto en Azure DevOps?' }))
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
  url?: string
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function richText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  const { text, content, type } = record(value)
  if (typeof text === 'string') return text
  if (Array.isArray(content)) return content.map(richText).filter(Boolean).join(type === 'paragraph' ? '' : '\n') || undefined
}

function jiraCriteriaKey(names: unknown) {
  return Object.entries(record(names)).find(([, name]) =>
    typeof name === 'string' && /^(acceptance criteria|criterios de aceptación)$/i.test(name))?.[0] ?? 'Acceptance Criteria'
}

export function storyFields(origin: 'jira' | 'azure', raw: unknown) {
  const data = record(raw)
  const fields = record(data.fields)
  const criteria = origin === 'jira' ? jiraCriteriaKey(data.names) : 'Microsoft.VSTS.Common.AcceptanceCriteria'
  const keys = origin === 'jira' ? ['summary', 'description', 'updated', criteria] :
    ['System.Title', 'System.Description', 'System.TeamProject', 'System.ChangedDate', criteria]
  return Object.fromEntries(keys.filter(k => Object.hasOwn(fields, k)).map(k => [k, fields[k]]))
}

export function remoteStory(origin: 'jira' | 'azure', raw: unknown): Story {
  const data = record(raw)
  const status = Number(data.status ?? data.statusCode)
  if (status === 401 || status === 403) throw new Error('Acceso denegado. Revisá la cuenta y permisos en el asistente.')
  if (status === 404) throw new Error('Historia inexistente o no visible para esta cuenta. Revisá el identificador y los permisos.')
  const jira = origin === 'jira'
  const fields = record(data.fields)
  const id = jira ? data.key : data.id
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('Respuesta sin identificador de historia.')
  const criteria = richText(fields[jira ? jiraCriteriaKey(data.names) : 'Microsoft.VSTS.Common.AcceptanceCriteria'])
  return { origin, id: String(id), title: richText(fields[jira ? 'summary' : 'System.Title']),
    description: richText(fields[jira ? 'description' : 'System.Description']),
    criteria: criteria ? [criteria] : undefined, url: richText(jira ? data.url ?? data.webUrl ?? data.self : data.url) }
}

export function markdownStory(origin: string, markdown: string): Story {
  const title = /^# (.+)$/m.exec(markdown)?.[1]
  const sections = markdown.replace(/^# .+$/m, '').split(/^## Criterios de aceptación\s*$/im)
  const criteria = sections[1]?.split(/^## /m)[0].split(/\r?\n/).map(s => s.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean)
  return { origin, title, description: sections[0].trim() || undefined, criteria }
}

export async function storyCommand(args: string[]) {
  const [provider, file, reason] = args
  if (provider === 'jira' && file && args.length <= 3) {
    const jira = (await readProject(process.cwd()))?.config.integrations?.jira
    if (!jira) throw new Error('Configurá Jira con nexo jira configure.')
    return JSON.stringify(remoteStory('jira', readJira(jira, file, reason)), null, 2)
  }
  if (provider === 'local' && args.length === 2)
    return JSON.stringify(markdownStory(file, await readFile(file, 'utf8')), null, 2)
  if ((provider !== 'jira' && provider !== 'azure') || args.length !== 1 || process.stdin.isTTY)
    throw new Error('Uso: nexo story local <archivo.md> o nexo story jira|azure con JSON por entrada estándar.')
  return JSON.stringify(remoteStory(provider, await readInput()), null, 2)
}

export async function readInput() {
  if (process.stdin.isTTY) throw new Error('Ingresá el objeto JSON por entrada estándar.')
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  let raw
  try { raw = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new Error('No pudimos leer la respuesta JSON. Revisá el formato y volvé a intentarlo.') }
  return raw
}
