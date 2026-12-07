import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { release } from './engram-mcp.js'

export const installGuide = 'https://github.com/Gentleman-Programming/engram/releases'
export class MissingEngram extends Error {}

// Verifica la versión y las opciones MCP que requiere el aislamiento por proyecto.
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
