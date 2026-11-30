import { lstat, mkdir, open, readFile, rename, rmdir, unlink, writeFile, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, join, relative, sep } from 'node:path'

export type Files = Map<string, string | Buffer>

export function pathParts(path: string) {
  const parts = path.split('/')
  if (parts.some(p => !p || p === '.' || p === '..' || /[<>:"\\|?*\x00-\x1f]|[. ]$/.test(p) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(p) || p.toLowerCase() === '.git'))
    throw new Error('Ruta no admitida. Revisá los nombres y las rutas relativas del plan.')
  return parts
}

export async function statIfPresent(path: string) {
  try { return await lstat(path) } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }
}

export async function checkPlan(root: string, files: Files, originals: Files = new Map()) {
  const names = new Set<string>()
  for (const name of files.keys()) {
    let current = root
    const parts = pathParts(name)
    for (const [i, part] of parts.entries()) {
      current = join(current, part)
      const info = await statIfPresent(current)
      const replacing = originals.has(name) && i === parts.length - 1
      if (replacing && (!info?.isFile() || !(await readFile(current)).equals(Buffer.from(originals.get(name)!))))
        throw new Error('El archivo cambió desde que se preparó el plan. Revisá ' + name)
      if (info && !replacing && (i === parts.length - 1 || !info.isDirectory()))
        throw new Error('Colisión en ' + name + '. Revisá la ruta antes de continuar.')
    }
    const key = name.toLowerCase()
    if (names.has(key)) throw new Error('Nombre duplicado en el plan: ' + name)
    names.add(key)
  }
}

async function replace(path: string, content: string | Buffer) {
  const temp = path + '.' + randomUUID()
  try {
    await writeFile(temp, content, { flag: 'wx', mode: (await lstat(path)).mode & 0o777 })
    await rename(temp, path)
  } finally { await rm(temp, { force: true }) }
}

export async function applyPlan(root: string, files: Files, originals: Files = new Map(), executable = new Set<string>()) {
  await checkPlan(root, files, originals)
  const written: string[] = []
  const createdDirs: string[] = []
  try {
    for (const [name, content] of files) {
      let dir = root
      for (const part of pathParts(name).slice(0, -1)) {
        dir = join(dir, part)
        const stat = await statIfPresent(dir)
        if (!stat) {
          await mkdir(dir)
          createdDirs.push(dir)
        } else if (!stat.isDirectory()) throw new Error('Colisión en ' + dirname(name))
      }
      const target = join(root, name)
      if (originals.has(name)) {
        await checkPlan(root, new Map([[name, content]]), originals)
        await replace(target, content)
        written.push(target)
        continue
      }
      const handle = await open(target, 'wx', executable.has(name) ? 0o777 : 0o666)
      written.push(target)
      try { await handle.writeFile(content) } finally { await handle.close() }
    }
  } catch (err) {
    for (const target of written.reverse()) {
      const original = originals.get(relative(root, target).split(sep).join('/'))
      if (original !== undefined) await replace(target, original)
      else await unlink(target)
    }
    for (const path of createdDirs.reverse()) await rmdir(path)
    throw err
  }
}
