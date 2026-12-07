import { expect, test, vi } from 'vitest'
import { mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setup } from '../src/setup'
import { init } from '../src/init'
import { wizard, type Question } from '../src/wizard'

vi.mock('../src/memory', async original => ({ ...await original<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))

test.each([false, true])('una interfaz alternativa respeta la confirmación %s', async apply => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-wizard-'))
  const notes: string[] = []
  const ui = wizard({
    note: message => notes.push(message),
    async ask(q: Question) {
      if (q.kind === 'select') return 'libre'
      if (q.kind === 'multiselect') return q.required ? ['codex'] : []
      if (q.kind === 'text') return ''
      expect(notes.join('\n')).toContain('.nexo/config.yaml')
      expect(await readdir(root)).toEqual([])
      return apply
    }
  })
  try {
    if (apply) expect(await init(root, ui)).toBe('Nexo está listo.\nAbrí Codex en este repositorio y pedile «auditá QA-123».')
    else {
      await expect(init(root, ui)).rejects.toThrow('cancelada')
      expect(await readdir(root)).toEqual([])
    }
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('el flujo rechaza opciones ajenas y confirmaciones ambiguas', async () => {
  const ui = wizard({ ask: async () => 'sí', note() {} })
  await expect(ui.confirm({ message: '¿Aplicar?', initialValue: false })).rejects.toThrow('Confirmá')
  await expect(ui.select({ message: 'Modo', options: [{ label: 'Libre', value: 'libre' }] })).rejects.toThrow('Elegí')
})

test('setup permite cancelar el refresco pendiente sin cambiar el inventario original', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-refresco-'))
  try {
    await init(root, wizard({ note() {}, async ask(q) {
      if (q.kind === 'select') return 'libre'
      if (q.kind === 'multiselect') return q.required ? ['codex'] : []
      return q.kind === 'confirm' ? true : ''
    } }))
    const index = join(root, '.nexo/local/sources.json')
    const before = await readFile(index)
    await writeFile(join(root, 'package.json'), '{"scripts":{"test":"vitest"}}')
    await expect(setup(root, wizard({ note() {}, async ask(q) {
      if (q.kind === 'multiselect') return []
      if (q.kind === 'confirm') return false
      throw new Error('Pregunta inesperada')
    } }))).rejects.toThrow('cancelada')
    expect(await readFile(index)).toEqual(before)
  } finally { await rm(root, { recursive: true, force: true }) }
})
