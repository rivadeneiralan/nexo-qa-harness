// Los pilotos recorren la instalación para los dos asistentes en cualquier máquina.
const cp = require('node:child_process')
const spawnSync = cp.spawnSync
cp.spawnSync = (command, args, options) =>
  ['which', 'where.exe'].includes(command) && ['codex', 'claude'].includes(args[0])
    ? { status: 0 } : spawnSync(command, args, options)
require('node:module').syncBuiltinESMExports()
