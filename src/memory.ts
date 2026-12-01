import { spawnSync } from 'node:child_process'
import { select } from '@clack/prompts'
import { windowsInstaller } from './engram-install.js'
import { answer } from './ui.js'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { localFile, type Host } from './native.js'
import { applyPlan, type Files } from './install.js'
import { readProject, configName } from './project.js'
import { stringify } from 'yaml'

export const installGuide = 'https://github.com/Gentleman-Programming/engram/releases'
class MissingEngram extends Error {}

export function engramVersion() {
  const p = spawnSync('engram', ['version'], { cwd: homedir(), encoding: 'utf8', windowsHide: true, timeout: 3000 })
  if ((p.error as NodeJS.ErrnoException)?.code === 'ENOENT') throw new MissingEngram('No encontramos Engram en el PATH de esta terminal.')
  const version = /^engram v?(dev|\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/im.exec(p.stdout?.trim() || '')?.[1]
  if (!version || p.status !== 0) throw new Error('Para usar memoria, instalá Engram desde ' + installGuide + ' y ejecutá nexo memory enable.')
  const help = spawnSync('engram', ['help'], { cwd: homedir(), encoding: 'utf8', windowsHide: true, timeout: 3000 })
  const usage = /^\s*mcp\s+([^\r\n]+)/m.exec(help.stdout || '')?.[1] ?? ''
  if (help.status !== 0 || !usage.includes('--tools') || !usage.includes('--project'))
    throw new Error('Engram ' + version + ' no anuncia MCP con alcance por proyecto. Revisá la versión o continuá sin memoria.')
  return version
}

export async function prepareEngram(interactive: boolean) {
  const brew = ['brew', 'install', 'gentleman-programming/tap/engram']
  const go = ['go', 'install', 'github.com/Gentleman-Programming/engram/v3/cmd/engram@latest']
  for (;;) {
    try { return engramVersion() } catch (err) {
      if (!(err instanceof MissingEngram)) throw err
      const manual = process.platform === 'win32'
        ? 'Descargá el ZIP de Windows de la versión estable y extraé engram.exe en una carpeta de tu PATH.'
        : 'Instalá el binario estable para tu sistema en una carpeta de tu PATH.'
      const hint = err.message + ' ' + manual + ' ' + installGuide
      if (!interactive) throw new Error(hint + ' Después ejecutá nexo memory enable.')
      console.log(hint)
    }
    const windows = await windowsInstaller()
    const installers = (process.platform === 'win32' ? [go] : [brew, go]).filter(([program]) =>
      spawnSync(program, [program === 'go' ? 'version' : '--version'], { cwd: homedir(), windowsHide: true, timeout: 3000, stdio: 'ignore' }).status === 0)
    const action = answer(await select({ message: '¿Cómo querés continuar con Engram?', options: [
      { value: 'retry', label: 'Ya lo instalé, volver a comprobar' },
      ...(windows ? [{ value: 'download', label: windows.label, hint: windows.hint }] : []),
      ...installers.map(command => ({ value: command[0], label: 'Instalar ahora con ' + command[0], hint: command.join(' ') })),
      { value: 'later', label: 'Recordarme que lo conecte después' }
    ] }))
    if (action === 'later') return
    if (action === 'download' && windows) {
      try {
        console.log('Descargando y verificando Engram…')
        await windows.install()
      } catch (err) { console.log('No pudimos instalar Engram. ' + (err as Error).message) }
    }
    const command = installers.find(([program]) => action === program)
    if (command) {
      const result = spawnSync(command[0], command.slice(1), { cwd: homedir(), stdio: 'inherit', windowsHide: true })
      if (result.status !== 0) console.log('La instalación no terminó. Revisá la salida del instalador o usá la descarga oficial.')
      else if (action === 'go') console.log('Verificá que el directorio de binarios de Go esté en tu PATH. Si lo agregaste recién, abrí otra terminal y ejecutá nexo memory enable.')
    }
  }
}

interface Memory { project: string }
const server = 'nexo-engram'
function readJson(text: string, path: string) {
  try { return JSON.parse(text) } catch { throw new Error('Revisá el JSON de ' + path) }
}
function args(project: string) { return ['mcp', '--project=' + project, '--tools=agent'] }

export async function memoryPlan(root: string, hosts: Host[], current?: Memory, disable = false, version = disable ? undefined : engramVersion()) {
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
      const newline = before.includes('\r\n') ? '\r\n' : '\n'
      const localBlock = (block + 'env = { ENGRAM_CLOUD_AUTOSYNC = "0" }\n').replaceAll('\n', newline)
      const legacy = block.replaceAll('\n', newline)
      const registered = before.includes(localBlock) ? localBlock : legacy
      const start = before.indexOf(registered)
      if (start >= 0) {
        const tail = before.slice(start + registered.length)
        const nextSetting = tail.split(/\r?\n/).map(line => line.trim()).find(line => line && !line.startsWith('#'))
        if (!current || nextSetting && !nextSetting.startsWith('[') || tail.includes(server))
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
      const legacy = { command: entry.command, args: entry.args }
      if (server in doc.mcpServers && (!current || ![entry, legacy].some(value => registered === JSON.stringify(value))))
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

export async function memoryCommand(action: string, root = process.cwd()) {
  if (!['enable', 'disable'].includes(action)) throw new Error('Usá nexo memory enable o nexo memory disable.')
  const p = await readProject(root)
  if (!p) throw new Error('Ejecutá nexo init en la raíz del proyecto.')
  const disable = action === 'disable'
  const pending = p.config.integrations?.engram
  if (disable && !p.config.memory && !pending) return 'La memoria está deshabilitada.'
  const version = disable ? undefined : await prepareEngram(Boolean(process.stdin.isTTY && process.stdout.isTTY))
  if ((disable && !p.config.memory) || (!disable && !version)) {
    if (disable) delete p.config.integrations.engram
    else p.config.integrations = { ...p.config.integrations, engram: true }
    await applyPlan(root, new Map([[configName, stringify(p.config)]]), new Map([[configName, p.raw]]))
    return disable ? 'La memoria está deshabilitada.' : 'Engram quedó pendiente. Para conectarlo, ejecutá nexo memory enable.'
  }
  const plan = await memoryPlan(root, p.config.assistants, p.config.memory, disable, version)
  if (pending) delete p.config.integrations.engram
  if (disable) delete p.config.memory
  else p.config.memory = plan.memory
  plan.files.set(configName, stringify(p.config))
  plan.originals.set(configName, p.raw)
  await applyPlan(root, plan.files, plan.originals)
  return disable ? 'Desconectamos la memoria del proyecto.' : 'Reiniciá el asistente, autorizá nexo-engram y verificá mem_current_project.'
}
