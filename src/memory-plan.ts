import { randomUUID } from 'node:crypto'
import { localFile } from './local-files.js'
import type { Host } from './hosts.js'
import type { Files } from './install.js'
import { engramVersion } from './engram-version.js'

interface Memory { project: string }
const server = 'nexo-engram'
function readJson(text: string, path: string) {
  try { return JSON.parse(text) } catch { throw new Error('Revisá el JSON de ' + path) }
}
function args(project: string, tools = 'mem_current_project') { return ['mcp', '--project=' + project, '--tools=' + tools] }

// Prepara el registro MCP por host y detecta configuraciones incompatibles antes de escribir.
export async function memoryPlan(root: string, hosts: Host[], current?: Memory, disable = false, version = disable ? undefined : engramVersion()) {
  const files: Files = new Map(), originals: Files = new Map()
  const identity = '.engram/config.json'
  const existing = await localFile(root, identity)
  const project = existing ? readJson(existing.toString(), identity)?.project_name : current?.project ?? 'nexo-' + randomUUID()
  if (typeof project !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,127}$/.test(project) || current && project !== current.project)
    throw new Error('Revisá project_name en .engram/config.json antes de conectar la memoria.')
  if (existing && !current) throw new Error('Ya existe .engram/config.json sin una identidad registrada por Nexo. Si te pertenece, confirmá su project_name como memory.project en .nexo/config.yaml. Para otro cliente, usá un proyecto separado.')
  if (!existing && !disable) files.set(identity, JSON.stringify({ project_name: project }, null, 2) + '\n')
  for (const host of hosts) {
    const path = host === 'codex' ? '.codex/config.toml' : '.mcp.json'
    const raw = await localFile(root, path)
    const before = raw?.toString() || ''
    let after
    if (host === 'codex') {
      const block = '[mcp_servers.nexo-engram]\ncommand = "engram"\nargs = ' + JSON.stringify(args(project)) + '\n'
      const newline = before.includes('\r\n') ? '\r\n' : '\n'
      const localBlock = (block + 'env = { ENGRAM_CLOUD_AUTOSYNC = "0" }\n').replaceAll('\n', newline)
      const legacy = block.replace('mem_current_project', 'agent').replaceAll('\n', newline)
      const registered = [localBlock, localBlock.replace('mem_current_project', 'agent'), legacy].find(value => before.includes(value)) ?? localBlock
      const start = before.indexOf(registered)
      if (start >= 0) {
        const tail = before.slice(start + registered.length)
        const nextSetting = tail.split(/\r?\n/).map(line => line.trim()).find(line => line && !line.startsWith('#'))
        if (!current || before.slice(0, start).includes(server) || nextSetting && !nextSetting.startsWith('[') || tail.includes(server))
          throw new Error('Revisá el registro MCP existente en ' + path)
        after = before.slice(0, start) + (disable ? '' : localBlock) + tail
      }
      else {
        if (before.includes(server) || /^\s*mcp_servers\s*=/m.test(before))
          throw new Error('Revisá el registro MCP existente en ' + path)
        after = disable ? before : before + (before ? newline : '') + localBlock
      }
    } else {
      const doc = before ? readJson(before, path) : {}
      if (!doc || typeof doc !== 'object' || Array.isArray(doc) ||
          doc.mcpServers !== undefined && (!doc.mcpServers || typeof doc.mcpServers !== 'object' || Array.isArray(doc.mcpServers)))
        throw new Error('Revisá el formato de ' + path)
      doc.mcpServers ??= {}
      const entry = { command: 'engram', args: args(project), env: { ENGRAM_CLOUD_AUTOSYNC: '0' } }
      const registered = JSON.stringify(doc.mcpServers[server])
      const legacy = { command: entry.command, args: args(project, 'agent') }
      if (server in doc.mcpServers && (!current || ![entry, legacy, { ...legacy, env: entry.env }].some(value => registered === JSON.stringify(value))))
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
  return { files, originals, version, memory: { project } }
}

// Integra los registros MCP al mismo plan de escritura que el proyecto.
export function mergeMemory(plan: Awaited<ReturnType<typeof memoryPlan>>, files: Files, originals: Files) {
  for (const [name, content] of plan.files) {
    if (files.has(name)) throw new Error('Colisión en ' + name)
    files.set(name, content)
  }
  for (const [name, content] of plan.originals) originals.set(name, content)
}
