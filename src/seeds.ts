import { isRecord } from './json-input.js'
import { execFileSync } from 'node:child_process'
import { lstat, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseDocument } from 'yaml'
import { type SeedSource, validateSource } from './config.js'
import { type Files, pathParts } from './install.js'

interface Entry {
  id: string
  name: string
  path: string
  technologies?: string[]
  description?: string
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function git(args: string[], cwd: string) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' } }).trim()
  } catch { throw new Error('Git no pudo obtener la plantilla. Revisá el acceso al repositorio y la referencia del catálogo elegido.') }
}

async function regularFile(path: string) {
  if (!(await lstat(path)).isFile()) throw new Error('La plantilla contiene una entrada que no es un archivo regular. Revisá su contenido.')
  return readFile(path)
}

// Obtiene el catálogo en una copia temporal y prepara los archivos de la plantilla elegida.
export async function collectSeed(input: SeedSource, choose: (entries: Entry[]) => Promise<string>) {
  const source = validateSource(input)
  const temp = await mkdtemp(join(tmpdir(), 'nexo-seed-'))
  try {
    git(['clone', '--no-checkout', '--', source.repository, '.'], temp)
    let ref = source.ref || 'HEAD'
    if (source.ref && git(['branch', '-r', '--list', 'origin/' + ref], temp))
      ref = 'refs/remotes/origin/' + ref
    git(['checkout', '--detach', ref], temp)
    const commit = git(['rev-parse', 'HEAD'], temp)
    const catalogFile = await regularFile(join(temp, 'catalog.yaml'))
    const doc = parseDocument(catalogFile.toString())
    if (doc.errors.length) throw new Error('No pudimos leer catalog.yaml. Revisá el formato del catálogo.')
    const catalog: unknown = doc.toJS()
    if (!isRecord(catalog) || !Array.isArray(catalog.seeds) || !catalog.seeds.length) throw new Error('El catálogo no tiene plantillas. Revisá catalog.yaml en el repositorio configurado.')
    const ids = new Set<string>()
    const entries: Entry[] = []
    for (const entry of catalog.seeds as unknown[]) {
      if (!isRecord(entry) || !hasText(entry.id) || !hasText(entry.name) || !hasText(entry.path) || ids.has(entry.id))
        throw new Error('Revisá las entradas de catalog.yaml. Cada plantilla necesita un id único, un nombre y una ruta.')
      if (entry.description !== undefined && !hasText(entry.description))
        throw new Error(`Revisá description de ${entry.id} en catalog.yaml. Debe ser un texto no vacío.`)
      if (entry.technologies !== undefined && (!Array.isArray(entry.technologies) || !entry.technologies.every(hasText)))
        throw new Error(`Revisá technologies de ${entry.id} en catalog.yaml. Debe ser una lista de textos no vacíos.`)
      entries.push({ id: entry.id, name: entry.name, path: entry.path, description: entry.description, technologies: entry.technologies })
      ids.add(entry.id)
      let dir = temp
      for (const part of pathParts(entry.path)) {
        dir = join(dir, part)
        if (!(await lstat(dir)).isDirectory()) throw new Error('La ruta de la plantilla debe apuntar a un directorio. Revisá catalog.yaml.')
      }
    }
    const selected = await choose(entries)
    const entry = entries.find(e => e.id === selected)
    if (!entry) throw new Error('La plantilla elegida no figura en el catálogo.')
    const files: Files = new Map()
    const executable = new Set<string>()
    async function collect(dir: string, prefix: string) {
      for (const item of await readdir(dir, { withFileTypes: true })) {
        const name = prefix + item.name
        pathParts(name)
        if (/^(\.nexo|\.agents|\.claude|\.codex)(\/|$)/i.test(name)) throw new Error('La plantilla contiene una ruta reservada. Revisá su contenido.')
        if (item.isDirectory()) await collect(join(dir, item.name), name + '/')
        else {
          const path = join(dir, item.name)
          files.set(name, await regularFile(path))
          if ((await lstat(path)).mode & 0o111) executable.add(name)
        }
      }
    }
    await collect(join(temp, entry.path), '')
    const { id, name, technologies, description } = entry
    return { files, executable, seed: { id, name, technologies, description, ...source, ref: source.ref || 'HEAD', commit } }
  } finally { await rm(temp, { recursive: true, force: true }) }
}
