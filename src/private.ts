import { localFile } from './local-files.js'
import { applyPlan, type Files } from './install.js'

export const privateDir = '.nexo/local/'
export const setupRecords = { inventory: 'inventory', utilities: 'utilities', environments: 'environments' } as const
export const qaInventoryFiles = { sources: 'sources', capabilities: 'capabilities' } as const

// Prepara las exclusiones Git para los datos privados de Nexo.
export async function privacyPlan(root: string, files: Files, originals: Files) {
  const ignore = '.nexo/.gitignore'
  const existing = await localFile(root,ignore)
  const before = String(files.get(ignore) ?? existing ?? '')
  const rules = ['/config.yaml','/local/','/stories/']
  const missing = rules.filter(rule => !before.split(/\r?\n/).includes(rule))
  if (missing.length) {
    files.set(ignore, before + (before && !before.endsWith('\n') ? '\n' : '') + missing.join('\n') + '\n')
    if (existing) originals.set(ignore, existing)
  }
}

// Incorpora datos locales y su protección al plan pendiente.
export async function privatePlan(root: string, name: string, value: unknown, files: Files, originals: Files) {
  const ignore = privateDir + '.gitignore'
  const previous = await localFile(root, ignore)
  if (previous?.toString().trimEnd().split(/\r?\n/).at(-1) !== '*') {
    if (previous) originals.set(ignore, previous)
    files.set(ignore, (previous ? previous.toString() + '\n' : '') + '*\n')
  }
  const path = privateDir + name + '.json'
  const old = await localFile(root, path)
  if (old) originals.set(path, old)
  files.set(path, JSON.stringify(value, null, 2) + '\n')
}

// Guarda el recurso local junto con sus exclusiones.
export async function writePrivate(root: string, name: string, value: unknown, expected?: Buffer | null) {
  const files: Files = new Map(), originals: Files = new Map()
  await privatePlan(root, name, value, files, originals)
  const path = privateDir + name + '.json'
  if (expected === null) originals.delete(path)
  else if (expected !== undefined) originals.set(path, expected)
  await applyPlan(root, files, originals)
}
