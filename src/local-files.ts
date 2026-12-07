import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { pathParts, statIfPresent } from './install.js'

// Identifica el contenido exacto usado para comparar recursos y revisiones.
export function digest(data: string | Buffer) {
  return createHash('sha256').update(data).digest('hex')
}

// Lee archivos regulares dentro del proyecto sin atravesar enlaces en la ruta.
export async function localFile(root: string, name: string) {
  const parts = pathParts(name)
  let path = root
  for (const [i, part] of parts.entries()) {
    path = join(path, part)
    const stat = await statIfPresent(path)
    if (!stat) return undefined
    if (i === parts.length - 1 && stat.isFile()) return readFile(path)
    if (!stat.isDirectory() || i === parts.length - 1) throw new Error('Ruta incompatible: ' + name)
  }
}
