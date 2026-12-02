import { spawnSync } from 'node:child_process'
import { select } from '@clack/prompts'
import { binaryInstaller } from './engram-install.js'
import { answer } from './ui.js'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { withEngram, release } from './engram-mcp.js'
import { homedir, tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { localFile, type Host } from './native.js'
import { applyPlan, type Files } from './install.js'
import { readProject, configName } from './project.js'
import { migrateKnowledge } from './learnings.js'
import { parseDocument } from 'yaml'

export const installGuide = 'https://github.com/Gentleman-Programming/engram/releases'
class MissingEngram extends Error {}

export function engramVersion() {
  const p = spawnSync('engram', ['version'], { cwd: homedir(), encoding: 'utf8', windowsHide: true, timeout: 3000 })
  if ((p.error as NodeJS.ErrnoException)?.code === 'ENOENT') throw new MissingEngram('No encontramos Engram en el PATH de esta terminal.')
  if (p.error) throw new Error('El sistema no pudo ejecutar Engram (' + ((p.error as NodeJS.ErrnoException).code ?? 'error') + '). Revisá los permisos y la política de tu equipo.')
  const version = /^engram v?(dev|\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/im.exec(p.stdout?.trim() || '')?.[1]
  if (version !== release || p.status !== 0) throw new Error('Para el alcance por proyecto, instalá Engram 3.7.2 desde ' + installGuide + ' y ejecutá nexo memory enable.')
  const help = spawnSync('engram', ['help'], { cwd: homedir(), encoding: 'utf8', windowsHide: true, timeout: 3000 })
  const usage = /^\s*mcp\s+([^\r\n]+)/m.exec(help.stdout || '')?.[1] ?? ''
  if (help.status !== 0 || !usage.includes('--tools') || !usage.includes('--project'))
    throw new Error('Engram ' + version + ' no anuncia MCP con alcance por proyecto. Verificá el ejecutable y los permisos.')
  return version
}

export async function prepareEngram(interactive: boolean) {
  const brew = ['brew', 'install', 'gentleman-programming/tap/engram']
  const go = ['go', 'install', 'github.com/Gentleman-Programming/engram/v3/cmd/engram@v3.7.2']
  for (;;) {
    try {
      const version = engramVersion()
      const dir = await mkdtemp(join(tmpdir(), 'nexo-preflight-'))
      try { await withEngram(dir, 'nexo-preflight', async () => {}, true) }
      finally { await rm(dir, { recursive: true, force: true }) }
      return version
    } catch (err) {
      if (!(err instanceof MissingEngram)) throw err
      const manual = process.platform === 'win32'
        ? 'Para la descarga directa, incluí %APPDATA%\\npm en tu PATH. También podés instalar manualmente engram.exe 3.7.2 en una carpeta del PATH.'
        : 'Para la descarga directa, incluí ~/.local/bin o ~/bin en tu PATH. También podés instalar Engram 3.7.2 manualmente.'
      const hint = err.message + ' ' + manual + ' ' + installGuide
      if (!interactive) throw new Error(hint + ' Después ejecutá nexo memory enable.')
      console.log(hint)
    }
    const binary = binaryInstaller()
    const installers = (process.platform === 'win32' ? [go] : [brew, go]).filter(([program]) =>
      spawnSync(program, [program === 'go' ? 'version' : '--version'], { cwd: homedir(), windowsHide: true, timeout: 3000, stdio: 'ignore' }).status === 0)
    const action = answer(await select({ message: '¿Cómo querés continuar con Engram?', options: [
      { value: 'retry', label: 'Ya lo instalé, volver a comprobar' },
      ...(binary ? [{ value: 'download', label: binary.label, hint: binary.hint }] : []),
      ...installers.map(command => ({ value: command[0], label: 'Instalar ahora con ' + command[0], hint: command.join(' ') })),
      { value: 'later', label: 'Cancelar la configuración' }
    ] }))
    if (action === 'later') throw new Error('Configuración cancelada. Instalá Engram ' + release + ' y volvé a ejecutar el comando.')
    if (action === 'download' && binary) {
      try {
        console.log('Descargando y verificando Engram…')
        await binary.install()
      } catch (err) { throw new Error('No pudimos instalar Engram. ' + (err as Error).message + ' Revisá el destino o instalalo manualmente desde ' + installGuide) }
    }
    const command = installers.find(([program]) => action === program)
    if (command) {
      const result = spawnSync(command[0], command.slice(1), { cwd: homedir(), stdio: 'inherit', windowsHide: true })
      if (result.status !== 0) throw new Error('La instalación no terminó. Revisá los permisos o instalá Engram desde ' + installGuide)
      else if (action === 'go') console.log('Verificá que el directorio de binarios de Go esté en tu PATH. Si lo agregaste recién, abrí otra terminal y ejecutá nexo memory enable.')
    }
  }
}

interface Memory { project: string }
const server = 'nexo-engram'
function readJson(text: string, path: string) {
  try { return JSON.parse(text) } catch { throw new Error('Revisá el JSON de ' + path) }
}
function args(project: string, tools = 'mem_current_project') { return ['mcp', '--project=' + project, '--tools=' + tools] }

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

export function mergeMemory(plan: Awaited<ReturnType<typeof memoryPlan>>, files: Files, originals: Files) {
  for (const [name, content] of plan.files) {
    if (files.has(name)) throw new Error('Colisión en ' + name)
    files.set(name, content)
  }
  for (const [name, content] of plan.originals) originals.set(name, content)
}

export async function configureMemory(root: string, p: NonNullable<Awaited<ReturnType<typeof readProject>>>, files: Files, originals: Files, version: string) {
  const plan = await memoryPlan(root, p.config.assistants, p.config.memory, false, version)
  mergeMemory(plan, files, originals)
  if (!p.config.memory || p.config.integrations?.engram) {
    const doc = parseDocument(p.raw.toString())
    doc.set('memory', plan.memory)
    if (p.config.integrations?.engram) doc.deleteIn(['integrations', 'engram'])
    files.set(configName, doc.toString())
    originals.set(configName, p.raw)
  }
}

export async function memoryCommand(action: string, root = process.cwd()) {
  if (action !== 'enable') throw new Error('Engram es obligatorio. Usá nexo memory enable para reparar la conexión.')
  const p = await readProject(root)
  if (!p) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  const version = await prepareEngram(Boolean(process.stdin.isTTY && process.stdout.isTTY))
  const files: Files = new Map(), originals: Files = new Map()
  await configureMemory(root, p, files, originals, version)
  await applyPlan(root, files, originals)
  await migrateKnowledge(root)
  return 'Reiniciá el asistente, autorizá nexo-engram y verificá mem_current_project.'
}
