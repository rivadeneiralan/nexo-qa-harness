import { agentFile } from './agents.js'
import { catalogPath, catalogUrl, parseCatalog } from './activities.js'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { pathParts, statIfPresent, type Files } from './install.js'

export const hosts = {
  codex: { instructions: 'AGENTS.md', skills: '.agents/skills' },
  claude: { instructions: 'CLAUDE.md', skills: '.claude/skills' }
} as const

export type Host = keyof typeof hosts
export function digest(data: string | Buffer) {
  return createHash('sha256').update(data).digest('hex')
}
export const instruction = '<!-- nexo:qa -->\nPara tareas de QA, consultá .nexo/config.yaml y el contexto relevante en .nexo/context/. Consultá nexo activities para elegir la skill. Para delegar, prepará nexo delegate ACTIVIDAD [IDENTIDAD] y convocá al agente nativo indicado en una sesión nueva sin fork. Pasale solo ese contexto, el objetivo y las restricciones. Verificá las referencias originales y conservá las decisiones en la historia. Si no podés comprobar contexto independiente, permisos o perfil, informalo y ofrecé una sesión separada. Para revisión en Codex, si necesitás garantizar solo lectura, iniciá una sesión separada con permisos de solo lectura. Si configuraste memoria, verificá mem_current_project en nexo-engram contra memory.project antes de cada sesión. Si falta autorización, hay sincronización externa o captura automática activa, o el ámbito difiere, seguí con los archivos locales. Buscá por proyecto y tema antes de guardar aprendizajes confirmados. Conservá solo referencias y decisiones breves, sin secretos, conversaciones ni volcados. Contrastá cada recuerdo con su fuente vigente.\n<!-- /nexo:qa -->\n'

export async function localFile(root: string, name: string) {
  const parts = pathParts(name)
  let path = root
  for (const [i, part] of parts.entries()) {
    path = join(path, part)
    const stat = await statIfPresent(path)
    if (!stat) return undefined
    if (i === parts.length - 1 && stat.isFile()) return readFile(path)
    if (!stat.isDirectory() || i === parts.length - 1) throw new Error('Ruta incompatible: ' + name)
  }
}

export async function nativeFiles(assistants: Host[], mode: string) {
  const data = await readFile(catalogUrl)
  const catalog = await parseCatalog(data.toString())
  const files: Files = new Map([[catalogPath, data]])
  const activities = catalog.activities.filter(a => a.skill && a.modes.includes(mode))
  for (const host of assistants) {
    if (!Object.hasOwn(hosts, host)) throw new Error('Revisá los asistentes en .nexo/config.yaml. Podés elegir Codex, Claude Code o ambos.')
    const { instructions, skills } = hosts[host]
    files.set(instructions, instruction)
    for (const activity of activities) {
      const name = activity.skill!
      const skillPath = skills + '/' + name + '/SKILL.md'
      const agent = agentFile(host, activity, catalog.profiles[activity.profile], skillPath)
      files.set(agent.path, agent.body)
      files.set(skillPath, await readFile(new URL('../skills/' + name + '/SKILL.md', import.meta.url)))
    }
  }
  return files
}

export async function planNative(root: string, assistants: Host[], mode: string, files: Files, originals: Files, hashes: Record<string, string>) {
  for (const [path, content] of await nativeFiles(assistants, mode)) {
    const existing = await localFile(root, path)
    if (existing && files.has(path)) throw new Error('Colisión en ' + path)
    if (path !== 'AGENTS.md' && path !== 'CLAUDE.md') {
      if (hashes[path] && existing) continue
      files.set(path, content)
      hashes[path] = digest(content)
      continue
    }
    const base = files.get(path) ?? existing ?? ''
    if (base.toString().includes('<!-- nexo:qa -->')) {
      if (hashes[path]) continue
      throw new Error('Nexo encontró una sección propia sin registrar. Revisá ' + path)
    }
    if (existing) originals.set(path, existing)
    files.set(path, Buffer.concat([Buffer.from(base), Buffer.from(base.length ? '\n\n' : ''), Buffer.from(content)]))
    hashes[path] = digest(content)
  }
}

