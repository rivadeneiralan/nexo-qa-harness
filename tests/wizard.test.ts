import { expect, test, vi } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, realpath, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setup } from '../src/setup'
import { init } from '../src/init'
import { chooseDestination } from '../src/destination'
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

test.each([true, false])('el destino de una nueva semilla admite el selector de carpetas (interfaz gráfica: %s)', async graphical => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-seed-destination-'))
  try {
    const parent = join(root, 'Mis proyectos QA')
    await mkdir(parent)
    const ui = wizard({ graphical, note() {}, async ask(q) {
      if (q.kind === 'select') return q.options.some(option => option.value === 'new') ? 'new' : 'current'
      if (q.kind !== 'text') throw new Error('Pregunta inesperada')
      if (q.message.includes('nombre') || q.message.includes('llama')) return 'proyecto-qa'
      expect(q.browseFolders).toBe(true)
      return parent
    } })
    expect(await chooseDestination(root, ui)).toEqual({ root: join(await realpath(parent), 'proyecto-qa'), create: true, git: false })
    expect(await readdir(parent)).toEqual([])
  } finally { await rm(root, { recursive: true, force: true }) }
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
