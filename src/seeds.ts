import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { isRecord } from './json-input.js'
import { type Files, pathParts, statIfPresent } from './install.js'
import { localFile } from './local-files.js'
import { version } from './project.js'

const packagedCatalog = fileURLToPath(new URL('../examples/nexo-qa-seeds', import.meta.url))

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

function parseEntries(raw: Buffer) {
  const doc = parseDocument(raw.toString())
  if (doc.errors.length) throw new Error('No pudimos leer catalog.yaml. Revisá el formato del catálogo.')
  const catalog: unknown = doc.toJS()
  if (!isRecord(catalog) || !Array.isArray(catalog.seeds) || !catalog.seeds.length)
    throw new Error('El catálogo no tiene plantillas. Revisá catalog.yaml.')
  const ids = new Set<string>()
  return catalog.seeds.map((entry: unknown): Entry => {
    if (!isRecord(entry) || !hasText(entry.id) || !hasText(entry.name) || !hasText(entry.path) || ids.has(entry.id))
      throw new Error('Revisá catalog.yaml. Cada plantilla necesita un id único, un nombre y una ruta.')
    if (entry.description !== undefined && !hasText(entry.description))
      throw new Error(`Revisá description de ${entry.id} en catalog.yaml. Debe ser un texto no vacío.`)
    if (entry.technologies !== undefined && (!Array.isArray(entry.technologies) || !entry.technologies.every(hasText)))
      throw new Error(`Revisá technologies de ${entry.id} en catalog.yaml. Debe ser una lista de textos no vacíos.`)
    ids.add(entry.id)
    return { id: entry.id, name: entry.name, path: entry.path, description: entry.description, technologies: entry.technologies }
  })
}

// npm renombra .gitignore durante la instalación. La plantilla conserva sus bytes con otro nombre.
function projectPath(path: string) {
  return path.replace(/(^|\/)\.gitignore\.template$/, '$1.gitignore')
}

// Revisa los nombres en cada nivel para que la misma plantilla sea válida en Windows y Unix.
async function templateFiles(dir: string, prefix = ''): Promise<string[]> {
  const names = new Set<string>()
  const paths: string[] = []
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + item.name
    pathParts(name)
    if (item.name === '.gitignore.template' && !item.isFile())
      throw new Error('La plantilla necesita un archivo regular para ' + name)
    const key = projectPath(item.name).toLowerCase()
    if (names.has(key)) throw new Error('Colisión de nombres en la plantilla: ' + name)
    names.add(key)
    if (/^(\.nexo|\.agents|\.claude|\.codex|\.engram|\.mcp\.json|node_modules|\.npmrc)$/i.test(item.name) ||
        /^\.env(?:\.|$)/i.test(item.name) && key !== '.env.example')
      throw new Error('La plantilla contiene una ruta reservada: ' + name)
    if (item.isDirectory()) paths.push(...await templateFiles(join(dir, item.name), name + '/'))
    else if (item.isFile()) paths.push(name)
    else throw new Error('La plantilla contiene una entrada incompatible: ' + name)
  }
  return paths
}

// Doctor y los dos wizards validan el mismo catálogo del paquete instalado.
export async function readSeedCatalog(root = packagedCatalog) {
  const directory = await statIfPresent(root)
  if (directory && !directory.isDirectory()) throw new Error('La carpeta del catálogo es incompatible.')
  const raw = await localFile(root, 'catalog.yaml')
  if (!raw) throw new Error('Falta catalog.yaml en el paquete de Nexo.')
  const templates = []
  for (const entry of parseEntries(raw)) {
    let dir = root
    for (const part of pathParts(entry.path)) {
      dir = join(dir, part)
      if (!(await statIfPresent(dir))?.isDirectory())
        throw new Error(`La ruta de ${entry.id} debe apuntar a un directorio de la plantilla. Revisá catalog.yaml.`)
    }
    const paths = await templateFiles(dir)
    if (!paths.length) throw new Error('La plantilla está vacía: ' + entry.id)
    templates.push({ ...entry, dir, paths })
  }
  return templates
}

// La copia entra al plan de instalación. Sus archivos quedan bajo control del proyecto.
export async function collectSeed(choose: (entries: Entry[]) => Promise<string>, root = packagedCatalog) {
  const entries = await readSeedCatalog(root)
  const selected = await choose(entries)
  const entry = entries.find(e => e.id === selected)
  if (!entry) throw new Error('La plantilla elegida no figura en el catálogo.')
  const files: Files = new Map()
  const executable = new Set<string>()
  for (const path of entry.paths) {
    const content = await localFile(root, entry.path + '/' + path)
    if (!content) throw new Error('Falta un archivo de la plantilla: ' + path)
    const target = projectPath(path)
    files.set(target, content)
    if ((await lstat(join(entry.dir, path))).mode & 0o111) executable.add(target)
  }
  const { id, name, technologies, description } = entry
  return { files, executable, seed: { id, name, technologies, description, nexoVersion: version } }
}
