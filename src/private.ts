import { localFile } from './native.js'
import { applyPlan, type Files } from './install.js'

export const privateDir = '.nexo/local/'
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

export async function writePrivate(root: string, name: string, value: unknown) {
  const files: Files = new Map(), originals: Files = new Map()
  await privatePlan(root, name, value, files, originals)
  await applyPlan(root, files, originals)
}
