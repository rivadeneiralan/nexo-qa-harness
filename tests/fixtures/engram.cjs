// Doble del transporte stdio para los pilotos del CLI en equipos sin el binario.
const cp = require('node:child_process')
const { syncBuiltinESMExports } = require('node:module')
const { createInterface } = require('node:readline')
if (require.main === module) {
  const project = process.argv.find(arg => arg.startsWith('--project=')).slice(10)
  const names = process.argv.find(arg => arg.startsWith('--tools=')).slice(8).split(',')
  createInterface({ input: process.stdin }).on('line', line => {
    const { id, method, params } = JSON.parse(line)
    if (id === undefined) return
    let result
    if (method === 'initialize') result = { serverInfo: { name: 'engram', version: '3.7.2' } }
    else if (method === 'tools/list') result = { tools: names.map(name => ({ name })) }
    else if (params.name === 'mem_current_project' || params.name === 'mem_search')
      result = { content: [{ type: 'text', text: JSON.stringify({ project, results: [] }) }] }
    else throw new Error('Operación inesperada en la fixture')
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
  })
} else {
  const { spawn, spawnSync } = cp
  cp.spawnSync = (cmd, args, options) => cmd === 'engram' && ['version', 'help'].includes(args[0])
    ? { status: 0, stdout: args[0] === 'version' ? 'engram 3.7.2' : '  mcp [--tools=PROFILE] [--project NAME]' }
    : spawnSync(cmd, args, options)
  cp.spawn = (cmd, args, options) => cmd === 'engram' ? spawn(process.execPath, [__filename, ...args], options) : spawn(cmd, args, options)
  syncBuiltinESMExports()
}
