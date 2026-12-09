import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { engramVersion, installGuide, MissingEngram } from './engram-version.js'
import { withEngram } from './engram-mcp.js'
import { readSeedCatalog } from './seeds.js'
import type { Wizard } from './wizard.js'
import type { Host } from './hosts.js'
import { nodeRange, type ProjectConfig } from './project.js'

export type CheckStatus = 'ok' | 'warn' | 'block' | 'not-checked'
export interface Check { id: string; status: CheckStatus; message: string; action?: string; label?: string; requirement?: string }

// Distingue presencia en el PATH de una sesión autenticada del proveedor.
export function toolCheck(tool: 'git' | 'codex' | 'claude' | 'acli', selected = false): Check {
  const found = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [tool],
    { cwd: homedir(), timeout: 3000, stdio: 'ignore', windowsHide: true }).status === 0
  const label = { git: 'Git', codex: 'Codex', claude: 'Claude Code', acli: 'ACLI' }[tool]
  return {
    id: 'tool.' + tool, status: found ? 'ok' : selected ? 'block' : 'warn', label,
    requirement: selected ? 'Requerido por el proyecto' : tool === 'git' ? 'Para trabajar con repositorios Git' : tool === 'acli' ? 'Para Jira por ACLI' : 'Uno de los dos asistentes',
    message: tool + ': ' + (found ? 'disponible' : 'ausente') + (selected ? ' (seleccionado para el proyecto)' : ''),
    action: !found && selected ? tool === 'acli' ? 'Instalá ACLI desde https://developer.atlassian.com/cloud/acli/guides/install-acli/ y revisá el PATH.' : 'Verificá la instalación de ' + tool + ' y el PATH de esta terminal.' : undefined
  }
}

// Permite reanalizar el requisito del modo o integración antes de seguir.
export async function requireTool(tool: 'git' | 'acli', ui: Wizard) {
  for (;;) {
    const check = toolCheck(tool, true)
    ui.checks([check])
    if (check.status === 'ok') return
    const choice = await ui.select({ message: 'Resolvé el bloqueo para continuar.', options: [
      { value: 'retry', label: 'Volver a analizar las dependencias', action: 'retry' },
      { value: 'cancel', label: 'Cancelar la configuración', action: 'cancel' }
    ] })
    if (choice === 'cancel') throw new Error('Operación cancelada.')
  }
}

// Contrasta la versión efectiva con los tres rangos admitidos por el paquete.
export function nodeCheck(current = process.versions.node): Check {
  const [major, minor] = current.split('.').map(Number)
  const compatible = major === 20 && minor >= 19 || major === 22 && minor >= 12 || major >= 24
  return { id: 'runtime.node', label: 'Node.js', requirement: 'Obligatorio', status: compatible ? 'ok' : 'block', message: 'Node ' + current + ' · requiere Node ' + nodeRange,
    action: compatible ? undefined : 'Instalá una versión compatible de Node y abrí otra terminal.' }
}

// El proceso MCP usa un directorio efímero para comprobar el protocolo sin tocar el proyecto.
export async function probeEngram(): Promise<{ check: Check; version?: string; missing?: boolean }> {
  try {
    const version = engramVersion()
    const dir = await mkdtemp(join(tmpdir(), 'nexo-preflight-'))
    try { await withEngram(dir, 'nexo-preflight', async () => {}, true) }
    finally { await rm(dir, { recursive: true, force: true }) }
    return { version, check: { id: 'memory.engram', label: 'Engram', requirement: 'Obligatorio', status: 'ok', message: 'Engram ' + version + ' respondió por MCP con alcance por proyecto.' } }
  } catch (err) {
    const missing = err instanceof MissingEngram
    const message = missing || err instanceof Error && err.constructor === Error ? (err as Error).message : 'No pudimos verificar Engram por MCP.'
    return { missing, check: { id: 'memory.engram', label: 'Engram', requirement: 'Obligatorio', status: 'block', message,
      action: 'Verificá Engram 3.7.2 en el PATH y su acceso local. ' + installGuide } }
  }
}

async function catalogCheck(): Promise<Check> {
  const check = { id: 'seed.catalog', label: 'Catálogo de plantillas', requirement: 'Para crear un proyecto desde una plantilla' }
  try {
    const entries = await readSeedCatalog()
    return { ...check, status: 'ok', message: `Catálogo oficial disponible · ${entries.length} plantillas.` }
  } catch (error) {
    const detail = error instanceof Error && !('code' in error) ? error.message : 'No pudimos leer sus archivos.'
    return { ...check, status: 'warn', message: 'Catálogo oficial inválido. ' + detail, action: 'Reinstalá el paquete de Nexo para usar una plantilla.' }
  }
}

// La autenticación de los asistentes se comprueba desde sus sesiones.
export async function preflight(config?: ProjectConfig, requireHost = true) {
  const engram = await probeEngram()
  const checks = [nodeCheck(), engram.check, toolCheck('git'), await catalogCheck()]
  const availableHosts: Host[] = []
  for (const host of ['codex', 'claude'] as const) {
    const check = toolCheck(host, config?.assistants.includes(host))
    if (check.status === 'ok') availableHosts.push(host)
    checks.push(check)
  }
  if (requireHost) {
    const names = availableHosts.map(host => host === 'codex' ? 'Codex' : 'Claude Code')
    checks.push({ id: 'hosts.available', label: 'Asistentes', status: names.length ? 'ok' : 'block',
      message: names.length ? 'Podés trabajar con ' + names.join(' o ') + '.' : 'Falta un asistente para continuar.',
      action: names.length ? undefined : 'Instalá Codex o Claude Code y volvé a analizar las dependencias.' })
  }
  return { engram, checks, availableHosts }
}

const labels = { ok: 'Disponible', warn: 'Aviso', block: 'Bloqueo', 'not-checked': 'Sin verificar' }
// Mantiene la misma explicación y acción en las dos interfaces.
export function checkText(check: Check) {
  return labels[check.status] + ' · ' + [check.message, check.action].filter(Boolean).join(' ')
}
