import { expect, test } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { collectSeed } from '../src/seeds'

test.each([
  ['seeds: [', 'formato'],
  ['seeds: []', 'plantillas'],
  ['seeds: [{id: a, name: A, path: uno}, {id: a, name: B, path: dos}]', 'id único'],
  ['seeds: [{id: a, name: A, path: ausente}]', 'directorio'],
  ['seeds: [{id: a, name: A, path: catalog.yaml}]', 'directorio'],
  ['seeds: [{id: a, name: A, path: /otro}]', 'Ruta'],
  ['seeds: [{id: a, name: A, path: uno/../otro}]', 'Ruta'],
  ['seeds: [{id: a, name: A, path: .git}]', 'Ruta']
])('rechaza el catálogo inválido antes de seleccionar · %s', async (catalog, error) => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-catalog-'))
  try {
    await mkdir(join(root, 'uno'))
    await writeFile(join(root, 'uno/archivo'), 'contenido')
    await writeFile(join(root, 'catalog.yaml'), catalog)
    await expect(collectSeed(() => { throw Error('selección inesperada') }, root)).rejects.toThrow(error)
    expect(await readFile(join(root, 'uno/archivo'), 'utf8')).toBe('contenido')
  } finally { await rm(root, { recursive: true, force: true }) }
})
