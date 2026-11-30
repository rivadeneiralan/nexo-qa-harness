import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { localFile, type Host } from './native.js'
import { applyPlan, type Files } from './install.js'
import { readProject, configName } from './project.js'
import { stringify } from 'yaml'

export const installGuide = 'https://github.com/Gentleman-Programming/engram/releases'
export function engramVersion() {
  const p = spawnSync('engram', ['version'], { encoding: 'utf8', windowsHide: true, timeout: 3000 })
  const version = /^engram v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/im.exec(p.stdout?.trim() || '')?.[1]
  if (!version || p.status !== 0) throw new Error('Para usar memoria, instalá Engram desde ' + installGuide + ' y ejecutá nexo memory enable.')
  return version
}

interface Memory { project: string }
const server = 'nexo-engram'
function readJson(text: string, path: string) {
  try { return JSON.parse(text) } catch { throw new Error('Revisá el JSON de ' + path) }
}
function args(project: string) { return ['mcp', '--project=' + project, '--tools=agent'] }

export async function memoryPlan(root: string, hosts: Host[], current?: Memory, disable = false) {
  if (!disable) engramVersion()
  const files: Files = new Map(), originals: Files = new Map()
  const identity = '.engram/config.json'
  const existing = await localFile(root, identity)
  const project = existing ? readJson(existing.toString(), identity)?.project_name : current?.project ?? 'nexo-' + randomUUID()
  if (typeof project !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,127}$/.test(project) || current && project !== current.project)
    throw new Error('Revisá project_name en .engram/config.json antes de conectar la memoria.')
  if (!existing && !disable) files.set(identity, JSON.stringify({ project_name: project }, null, 2) + '\n')
  for (const host of hosts) {
    const path = host === 'codex' ? '.codex/config.toml' : '.mcp.json'
    const raw = await localFile(root, path)
    const before = raw?.toString() || ''
    let after
    if (host === 'codex') {
      const block = '[mcp_servers.nexo-engram]\ncommand = "engram"\nargs = ' + JSON.stringify(args(project)) + '\n'
      if (before.includes(block)) after = disable ? before.replace(block, '') : before
      else {
        if (before.includes(server) || /^\s*mcp_servers\s*=/m.test(before))
          throw new Error('Revisá el registro MCP existente en ' + path)
        after = disable ? before : before + (before ? '\n' : '') + block
      }
    } else {
      const doc = before ? readJson(before, path) : {}
      if (!doc || typeof doc !== 'object' || Array.isArray(doc) ||
          doc.mcpServers !== undefined && (!doc.mcpServers || typeof doc.mcpServers !== 'object' || Array.isArray(doc.mcpServers)))
        throw new Error('Revisá el formato de ' + path)
      doc.mcpServers ??= {}
      const entry = { command: 'engram', args: args(project) }
      if (server in doc.mcpServers && JSON.stringify(doc.mcpServers[server]) !== JSON.stringify(entry))
        throw new Error('Revisá el registro MCP existente en ' + path)
      if (disable) delete doc.mcpServers[server]
      else doc.mcpServers[server] = entry
      after = !before && disable ? '' : JSON.stringify(doc, null, 2) + '\n'
    }
    if (before !== after) {
      files.set(path, after)
      if (raw) originals.set(path, raw)
    }
  }
  return { files, originals, memory: { project } }
}

export async function memoryCommand(action: string, root = process.cwd()) {
  if (!['enable', 'disable'].includes(action)) throw new Error('Usá nexo memory enable o nexo memory disable.')
  const p = await readProject(root)
  if (!p) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  const disable = action === 'disable'
  if (disable && !p.config.memory) return 'La memoria está deshabilitada.'
  const plan = await memoryPlan(root, p.config.assistants, p.config.memory, disable)
  if (disable) delete p.config.memory
  else p.config.memory = plan.memory
  plan.files.set(configName, stringify(p.config))
  plan.originals.set(configName, p.raw)
  await applyPlan(root, plan.files, plan.originals)
  return disable ? 'Desconectamos la memoria del proyecto.' : 'Reiniciá el asistente, autorizá nexo-engram y verificá mem_current_project.'
}
