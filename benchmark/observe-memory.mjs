import fs from 'node:fs/promises'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { normalize } from 'node:path'

const seen = new Set()
let queries = 0, repeatedReads = 0
function count(key) {
  if (seen.has(key)) repeatedReads++
  seen.add(key)
}
const read = fs.readFile
fs.readFile = function (path, ...args) {
  if (typeof path === 'string') {
    count(normalize(path))
    if (path.replaceAll('\\', '/').endsWith('/.nexo/context/reglas.json')) queries++
  }
  return read.call(this, path, ...args)
}
const spawn = cp.spawn
cp.spawn = function (file, args, options) {
  const child = spawn.call(this, file, args, options)
  if (args?.[0] === 'mcp' && child.stdin) {
    const write = child.stdin.write
    child.stdin.write = function (line, ...rest) {
      const { params } = JSON.parse(String(line))
      if (params?.name === 'mem_search') queries++
      if (params?.name === 'mem_get_observation') count('observation-' + params.arguments.id)
      return write.call(this, line, ...rest)
    }
  }
  return child
}
syncBuiltinESMExports()
process.on('exit', () => process.stderr.write(JSON.stringify({ queries, repeatedReads }) + '\n'))
