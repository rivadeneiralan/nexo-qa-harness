import { join } from 'node:path'
import { readdir } from 'node:fs/promises'
import { pathParts, statIfPresent, type Files } from './install.js'
import { localFile, digest } from './local-files.js'
import { privateDir, qaInventoryFiles, setupRecords } from './private.js'
import { hosts, instructionBlock, managedPart, sharedInstructions } from './hosts.js'
import { configName, manifest, manifestName, readManifest } from './project.js'

async function usesPrettier(root: string, files: Files) {
  const names = [...files.keys()]
  try { names.push(...await readdir(root)) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  if (names.some(name => /^(?:\.prettierignore|\.prettierrc(?:\.(?:json5?|ya?ml|toml|[cm]?[jt]s))?|prettier\.config\.[cm]?[jt]s)$/.test(name))) return true
  const raw = files.get('package.json') ?? await localFile(root, 'package.json')
  if (!raw) return false
  try {
    const pkg = JSON.parse(raw.toString())
    return ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].some(key => Object.hasOwn(pkg[key] ?? {}, 'prettier')) || Object.hasOwn(pkg, 'prettier')
  } catch { return false }
}

// Init y setup también pueden recibir instrucciones del formato anterior a la protección.
async function verifyInstalled(root: string, files: Files, originals: Files, hashes: Record<string, string>) {
  for (const [path, expected] of Object.entries(hashes)) {
    if (files.has(path)) continue
    const old = await localFile(root, path)
    const part = old && managedPart(path, old)
    if (!old || !part || expected !== digest(part))
      throw new Error('Compará y restaurá el recurso de Nexo en ' + path + ' antes de reintentar.')
    if (!sharedInstructions(path)) continue
    const desired = instructionBlock(path === hosts.codex.instructions ? 'codex' : 'claude')
    if (expected === digest(desired)) continue
    originals.set(path, old)
    files.set(path, old.toString().replace(part.toString(), desired + (part.toString().match(/\r?\n$/)?.[0] ?? '')))
    hashes[path] = digest(desired)
    files.set(manifestName, manifest(hashes))
  }
}

// Reemplaza solo el bloque identificado y deja las reglas propias en el mismo orden.
export async function formatterPlan(root: string, files: Files, originals: Files, planned?: Record<string, string>, checkInstalled = true) {
  if (!await usesPrettier(root, files)) return
  const installed = planned ? undefined : await readManifest(root)
  const hashes = planned ?? installed!.resources
  if (checkInstalled) await verifyInstalled(root, files, originals, hashes)
  if (installed && files.has(manifestName)) originals.set(manifestName, installed.raw)
  const name = '.prettierignore'
  const existing = await localFile(root, name)
  const before = String(files.get(name) ?? existing ?? '')
  if (existing && !Buffer.from(existing.toString()).equals(existing)) throw new Error('Revisá la codificación de .prettierignore antes de actualizar.')
  const eol = before.includes('\r\n') ? '\r\n' : '\n'
  const start = '# nexo:qa'
  const end = '# /nexo:qa'
  const markers = [...before.matchAll(/^(# \/?nexo:qa)\r?$/gm)]
  if (markers.length && (markers.length !== 2 || markers[0][1] !== start || markers[1][1] !== end))
    throw new Error('Revisá los límites del bloque de Nexo en .prettierignore antes de actualizar.')
  const inventory = Object.values(qaInventoryFiles).map(key => privateDir + key + '.json')
  for (const key of Object.values(setupRecords)) {
    const path = privateDir + key + '.json'
    if (files.has(path) || (await statIfPresent(join(root, path)))?.isFile()) inventory.push(path)
  }
  const names = [configName, manifestName, ...inventory, ...Object.keys(hashes).filter(path => !sharedInstructions(path))]
  const rules = [...new Set(names)].sort().map(path => '/' + pathParts(path).join('/').replace(/[\[\]]/g, '\\$&'))
  const block = [start, ...rules, end].join(eol)
  const userRules = markers.length
    ? before.slice(0, markers[0].index) + before.slice(markers[1].index! + end.length).replace(/^\r?\n/, '')
    : before
  const after = userRules + (userRules && !userRules.endsWith('\n') ? eol : '') + block + eol
  if (before === after) return
  if (existing) originals.set(name, existing)
  files.set(name, after)
}
