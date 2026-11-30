import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { text } from '@clack/prompts'
import { answer } from './ui.js'

export interface SeedSource { repository: string; ref?: string }

export function configPath() {
  const base = process.platform === 'win32' ? process.env.APPDATA : process.env.XDG_CONFIG_HOME
  return join(base || join(homedir(), '.config'), 'nexo', 'config.json')
}

export function validateSource(input: unknown): SeedSource {
  if (!input || typeof input !== 'object' || !('repository' in input) || typeof input.repository !== 'string')
    throw new Error('Indicá el repositorio del catálogo de plantillas.')
  const repository = input.repository.trim()
  // Git admite SSH tanto con URL como con sintaxis scp.
  const scp = /^git@[\w.-]+:[\w./-]+\/nexo-qa-seeds(?:\.git)?$/.test(repository)
  if (!scp) {
    let url: URL
    try { url = new URL(repository) } catch { throw new Error('Ingresá una URL Git válida.') }
    if (!['https:', 'ssh:', 'file:'].includes(url.protocol) || url.password || url.search || url.hash ||
      (url.username && !(url.protocol === 'ssh:' && url.username === 'git')) ||
      !/\/nexo-qa-seeds(?:\.git)?\/?$/.test(url.pathname) || /[\s\\]/.test(repository))
      throw new Error('Ingresá una URL de nexo-qa-seeds sin credenciales ni parámetros.')
  }
  const ref = 'ref' in input ? input.ref : undefined
  if (ref !== undefined && (typeof ref !== 'string' || !ref || ref.startsWith('-') ||
      /[\s~^:?*\[\\\x00-\x1f\x7f]|\.\.|@\{/.test(ref)))
    throw new Error('La referencia Git es inválida. Indicá una rama, un tag o un commit.')
  return { repository, ...(ref ? { ref } : {}) }
}

export async function readSource(file = configPath()) {
  let raw: string
  try { raw = await readFile(file, 'utf8') } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error('No pudimos leer la configuración global. Revisá los permisos del archivo.')
  }
  try { return validateSource(JSON.parse(raw)) } catch {
    throw new Error('Configuración global inválida. Ejecutá nexo configure.')
  }
}

export async function saveSource(input: SeedSource, file = configPath()) {
  const source = validateSource(input)
  await mkdir(dirname(file), { recursive: true })
  const tmp = file + '.' + randomUUID()
  try {
    await writeFile(tmp, JSON.stringify(source, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    await rename(tmp, file)
  } finally { await rm(tmp, { force: true }) }
}

export async function configure() {
  const repository = answer(await text({ message: '¿Cuál es la URL Git de nexo-qa-seeds?' }))
  const ref = answer(await text({ message: '¿Qué rama, tag o commit querés usar? Dejalo vacío para usar la rama predeterminada.', defaultValue: '' }))
  await saveSource({ repository, ref: ref || undefined })
  return 'Guardamos la configuración global de Nexo.'
}
