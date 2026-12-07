import { lstat, mkdir, open, readFile, rename, rmdir, unlink, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { realpath } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { createHash, randomUUID } from 'node:crypto'
import { dirname, join, relative, sep } from 'node:path'

export type Files = Map<string, string | Buffer>

// Rechaza rutas que saldrían del plan o chocarían con nombres reservados.
export function pathParts(path: string) {
  const parts = path.split('/')
  if (parts.some(p => !p || p === '.' || p === '..' || /[<>:"\\|?*\x00-\x1f]|[. ]$/.test(p) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(p) || p.toLowerCase() === '.git'))
    throw new Error('Ruta no admitida. Revisá los nombres y las rutas relativas del plan.')
  return parts
}

// Distingue una ruta ausente de un error de acceso sin seguir enlaces.
export async function statIfPresent(path: string) {
  try { return await lstat(path) } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }
}

// Contrasta los originales y detecta colisiones antes de escribir.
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

// Aplica el conjunto confirmado y revierte cambios propios ante un fallo.
export async function applyPlan(root: string, files: Files, originals: Files = new Map(), executable = new Set<string>(), removals: Files = new Map()) {
  if (!files.size && !removals.size) return
  await withProjectLock(root, () => applyLocked(root, files, originals, executable, removals))
}

// Evita que dos operaciones modifiquen al mismo tiempo el mismo recurso.
export async function withProjectLock<T>(root: string, operation: () => Promise<T>, namespace = 'write') {
  const location = await realpath(root)
  const identity = process.platform === 'win32' ? location.toLowerCase() : location
  const lock = join(tmpdir(), 'nexo-' + namespace + '-' + createHash('sha256').update(identity).digest('hex') + '.lock')
  // Serializá la comprobación y el reemplazo para detectar planes concurrentes basados en la misma revisión.
  const deadline = Date.now() + 5000
  for (;;) {
    try {
      await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 })
      break
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
      if (Date.now() >= deadline) throw new Error('Hay una escritura pendiente. Si el proceso indicado ya terminó, quitá ' + lock + ' y reintentá.')
      await delay(30)
    }
  }
  try {
    return await operation()
  } finally { await unlink(lock) }
}

// Anexar al archivo privado evita copiar su contenido a un temporal fuera de las exclusiones de Git.
export async function appendLocalEntries(root: string, name: string, previous: Buffer | undefined, suffix: string, isPrivate: () => Promise<boolean>) {
  await withProjectLock(root, async () => {
    const files: Files = new Map([[name, suffix]])
    await checkPlan(root, files, previous ? new Map([[name, previous]]) : undefined)
    if (!await isPrivate()) throw new Error('Revisá la exclusión de Git antes de completar ' + name + '.')
    if (!previous) return applyLocked(root, files, new Map(), new Set(), new Map())
    const handle = await open(join(root, name), 'r+')
    try {
      if (!(await handle.readFile()).equals(previous)) throw new Error('Cambió ' + name + '. Retomá el caso.')
      try {
        await handle.writeFile(suffix)
      } catch (error) {
        await handle.truncate(previous.length)
        throw error
      }
    } finally { await handle.close() }
  })
}

async function applyLocked(root: string, files: Files, originals: Files, executable: Set<string>, removals: Files) {
  await checkPlan(root, files, originals)
  await checkPlan(root, removals, removals)
  const removed: string[] = []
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
      const mode = /(?:^|\/)\.env(?:\.|$)/.test(name) ? 0o600 : 0o666
      const handle = await open(target, 'wx', executable.has(name) ? 0o777 : mode)
      written.push(target)
      try { await handle.writeFile(content) } finally { await handle.close() }
    }
    for (const [name, original] of removals) {
      await checkPlan(root, new Map([[name, original]]), removals)
      await unlink(join(root, name))
      removed.push(name)
    }
  } catch (err) {
    for (const name of removed) await writeFile(join(root, name), removals.get(name)!, { flag: 'wx' })
    for (const target of written.reverse()) {
      const original = originals.get(relative(root, target).split(sep).join('/'))
      if (original !== undefined) await replace(target, original)
      else await unlink(target)
    }
    for (const path of createdDirs.reverse()) await rmdir(path)
    throw err
  }
}
