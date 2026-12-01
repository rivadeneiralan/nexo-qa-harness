import { applyPlan } from './install.js'
import { parse, stringify } from 'yaml'
import { readFileSync } from 'node:fs'
import { localFile, hosts, type Host } from './native.js'

const metadata = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export const version: string = metadata.version
export const nodeRange: string = metadata.engines.node
export const configName = '.nexo/config.yaml'
export const manifestName = '.nexo/managed.json'

export async function readProject(root: string) {
  const raw = await localFile(root, configName)
  if (!raw) return
  try {
    const config = parse(raw.toString())
    if (!['libre', 'adopt', 'seed'].includes(config.mode) || !Array.isArray(config.assistants) ||
        !config.assistants.length || !config.assistants.every((s: Host) => Object.hasOwn(hosts, s)))
      throw new Error()
    return { raw, config }
  } catch { throw new Error('Configuración inválida en ' + configName) }
}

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

export function manifest(resources: Record<string, string>) {
  return JSON.stringify({ version, resources }, null, 2) + '\n'
}

export async function editProject(change: (config: NonNullable<Awaited<ReturnType<typeof readProject>>>['config']) => Promise<void>) {
  const root = process.cwd()
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  await change(project.config)
  await applyPlan(root, new Map([[configName, stringify(project.config)]]), new Map([[configName, project.raw]]))
}
