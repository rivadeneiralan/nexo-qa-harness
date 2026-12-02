import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

export const release = '3.7.2'
const names = ['mem_current_project', 'mem_search', 'mem_get_observation', 'mem_save', 'mem_update'] as const
type Tool = typeof names[number]
export type EngramCall = (name: Tool, args: Record<string, unknown>) => Promise<Record<string, any>>

// Un proceso stdio por operación permite verificar el ámbito antes de consultar o guardar.
export async function withEngram<T>(root: string, project: string, work: (call: EngramCall) => Promise<T>, probe = false, executable = 'engram') {
  if (process.env.ENGRAM_URL?.trim()) throw new Error('Nexo requiere Engram local. Revisá ENGRAM_URL en esta sesión.')
  const child = spawn(executable, ['mcp', '--project=' + project, '--tools=' + names.join(',')], {
    cwd: root, env: { ...process.env, ENGRAM_CLOUD_AUTOSYNC: '0', ...(probe ? { ENGRAM_DATA_DIR: root } : {}) },
    stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true
  })
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()))
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const stopped = new Promise<never>((_, reject) => {
    const fail = () => reject(new Error('Engram no respondió por MCP. Revisá el binario, sus permisos y nexo doctor.'))
    child.once('error', fail)
    child.stdin.on('error', fail)
    child.once('exit', fail)
  })
  // La salida normal también despierta las lecturas pendientes.
  void stopped.catch(() => {})
  let id = 0
  async function request(method: string, params: object) {
    const seq = ++id
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: seq, method, params }) + '\n')
    const timeout = setTimeout(() => child.kill(), 10000)
    try {
      for (;;) {
        const line = await Promise.race([lines.next(), stopped])
        if (line.done || line.value.length > 1000000) throw new Error('Respuesta MCP incompleta de Engram.')
        let msg
        try { msg = JSON.parse(line.value) } catch { throw new Error('Engram devolvió una respuesta MCP inválida.') }
        if (msg.id === undefined) continue
        if (msg.id !== seq || msg.error || !msg.result) throw new Error('Engram rechazó la operación MCP.')
        return msg.result
      }
    } finally { clearTimeout(timeout) }
  }
  const call: EngramCall = async (name, args) => {
    const result = await request('tools/call', { name, arguments: args })
    if (result.isError && name === 'mem_search') {
      // Un proyecto recién inicializado todavía no tiene observaciones en Engram.
      try {
        const error = JSON.parse(result.content?.[0]?.text)
        if (error.error_code === 'unknown_project' && error.message === 'Project "' + project + '" not found in store') return { project, results: [] }
      } catch { /* Se informa el rechazo del transporte abajo. */ }
    }
    if (result.isError) throw new Error('Engram rechazó ' + name + '. Verificá el ámbito, los permisos y la fuente.')
    let value
    try { value = JSON.parse(result.content?.[0]?.text ?? 'null') } catch { throw new Error('Engram devolvió un resultado incompleto para ' + name + '.') }
    if (!value || value.project !== project) throw new Error('El ámbito devuelto por Engram no coincide con el proyecto.')
    return value
  }
  try {
    const hello = await request('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'nexo', version: '1' } })
    if (hello.serverInfo?.name !== 'engram' || hello.serverInfo.version !== release) throw new Error('Instalá Engram 3.7.2 para usar este protocolo.')
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    if (probe) {
      const { tools } = await request('tools/list', {})
      if (!names.every(n => tools?.some((t: {name: string}) => t.name === n))) throw new Error('Faltan herramientas MCP de Engram. Instalá la versión 3.7.2.')
    }
    await call('mem_current_project', {})
    return await work(call)
  } finally {
    child.stdin.end()
    const force = setTimeout(() => child.kill(), 1000)
    try { await closed } finally { clearTimeout(force) }
  }
}
