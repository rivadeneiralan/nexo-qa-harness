import { defaultDelegation, validDelegation, type DelegationMode } from './config.js'
import type { Jira } from './jira.js'
import { isRecord } from './json-input.js'
import { applyPlan } from './install.js'
import { parseDocument, stringify } from 'yaml'
import { readFileSync } from 'node:fs'
import { localFile } from './local-files.js'
import { hosts, type Host } from './hosts.js'

const metadata = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export const version: string = metadata.version
export const nodeRange: string = metadata.engines.node
export const configName = '.nexo/config.yaml'
export const manifestName = '.nexo/managed.json'

export interface ProjectConfig {
  mode: 'libre' | 'adopt' | 'seed'
  assistants: Host[]
  delegation?: DelegationMode
  integrations?: { local?: boolean; engram?: boolean; jira?: Jira | { instance?: undefined; method?: undefined }; azure?: { organization: string; project: string } }
  memory?: { project: string }
  discovery?: { framework?: string; evidence?: string[] }
  seed?: { id: string; name?: string; description?: string; technologies?: string[] } &
    ({ nexoVersion: string } | { repository: string; ref?: string; commit?: string })
}

function validProject(value: unknown): value is ProjectConfig {
  if (!isRecord(value) || typeof value.mode !== 'string' || !['libre', 'adopt', 'seed'].includes(value.mode) ||
      !Array.isArray(value.assistants) || !value.assistants.length ||
      !value.assistants.every(host => typeof host === 'string' && Object.hasOwn(hosts, host))) return false
  if (value.delegation !== undefined && !validDelegation(value.delegation)) return false
  const { integrations, memory, discovery, seed } = value
  if (memory !== undefined && (!isRecord(memory) || typeof memory.project !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,127}$/.test(memory.project))) return false
  const texts = (v: unknown) => Array.isArray(v) && v.every(s => typeof s === 'string')
  if (discovery !== undefined && (!isRecord(discovery) || discovery.framework !== undefined && typeof discovery.framework !== 'string' ||
      discovery.evidence !== undefined && !texts(discovery.evidence))) return false
  if (seed !== undefined && (!isRecord(seed) || typeof seed.id !== 'string' ||
      (typeof seed.repository !== 'string' && typeof seed.nexoVersion !== 'string') ||
      ['repository', 'ref', 'commit', 'nexoVersion', 'name', 'description'].some(k => seed[k] !== undefined && typeof seed[k] !== 'string') ||
      seed.technologies !== undefined && !texts(seed.technologies))) return false
  if (integrations === undefined) return true
  if (!isRecord(integrations)) return false
  const { jira, azure } = integrations
  return ['local','engram'].every(k => integrations[k] === undefined || typeof integrations[k] === 'boolean') &&
    (jira === undefined || isRecord(jira) && (Object.keys(jira).length === 0 || typeof jira.instance === 'string') &&
      (jira.accountHash === undefined || typeof jira.accountHash === 'string' && /^[a-f0-9]{64}$/.test(jira.accountHash)) &&
      (jira.method === undefined || jira.method === 'acli' || jira.method === 'mcp' || jira.method === 'mcp-acli')) &&
    (azure === undefined || isRecord(azure) && typeof azure.organization === 'string' && typeof azure.project === 'string')
}

// Valida el YAML y conserva los bytes originales para detectar cambios concurrentes.
export async function readProject(root: string) {
  const raw = await localFile(root, configName)
  if (!raw) return
  try {
    // El parser conserva avisos en el documento sin imprimir fragmentos del YAML privado.
    const doc = parseDocument(raw.toString())
    if (doc.errors.length) throw new Error()
    const config: unknown = doc.toJS()
    if (!validProject(config)) throw new Error()
    config.delegation ??= defaultDelegation
    return { raw, config }
  } catch { throw new Error('Configuración inválida en ' + configName) }
}

// Valida las huellas de recursos antes de planificar una actualización.
export async function readManifest(root: string) {
  const raw = await localFile(root, manifestName)
  if (!raw) throw new Error('Falta ' + manifestName + '. Revisá la instalación.')
  try {
    const { version, resources } = JSON.parse(raw.toString())
    if (typeof version !== 'string' || !resources || typeof resources !== 'object' || Array.isArray(resources) ||
        !Object.values(resources).every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))) throw new Error()
    return { raw, version, resources: resources as Record<string, string> }
  } catch { throw new Error('El manifiesto de recursos es inválido. Revisá ' + manifestName + '.') }
}

// Serializa las huellas gestionadas junto con la versión que las generó.
export function manifest(resources: Record<string, string>) {
  return JSON.stringify({ version, resources }, null, 2) + '\n'
}

// Aplica el cambio contra los bytes que se leyeron al abrir la configuración.
export async function editProject(change: (config: NonNullable<Awaited<ReturnType<typeof readProject>>>['config']) => Promise<void>) {
  const root = process.cwd()
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  await change(project.config)
  await applyPlan(root, new Map([[configName, stringify(project.config)]]), new Map([[configName, project.raw]]))
}
