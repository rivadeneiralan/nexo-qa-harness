import { join } from 'node:path'
import { statIfPresent } from './install.js'

export const hosts = {
  codex: { instructions: 'AGENTS.md', skills: '.agents/skills' },
  claude: { instructions: 'CLAUDE.md', skills: '.claude/skills' }
} as const

export type Host = keyof typeof hosts

// Ambos hosts consultan la misma preferencia sin leer ni copiar su contenido.
export async function hostPreferences(root: string) {
  const path = '.nexo/hosts/local.md'
  if ((await statIfPresent(join(root, '.nexo/hosts')))?.isDirectory() &&
      (await statIfPresent(join(root, path)))?.isFile()) return path
  return null
}

// Un único nodo HTML conserva su contenido con proseWrap y cualquier final de línea.
export const instructionBlock = (host: Host) =>
  '<!-- nexo:qa -->Para trabajar con Nexo, leé .nexo/hosts/' + host + '.md.<!-- /nexo:qa -->'

export function sharedInstructions(name: string) {
  return name === 'AGENTS.md' || name === 'CLAUDE.md'
}

// Aísla el bloque gestionado al comprobar archivos de instrucciones compartidos.
export function managedPart(path: string, data: Buffer) {
  if (!sharedInstructions(path)) return data
  const match = /<!-- nexo:qa -->(?:[^\r\n]*?<!-- \/nexo:qa -->|[\s\S]*?<!-- \/nexo:qa -->(?:\r?\n)?)/g
  const blocks = [...data.toString().matchAll(match)]
  if (blocks.length === 1) return Buffer.from(blocks[0][0])
}
