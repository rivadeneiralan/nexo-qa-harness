import { expect, test, vi } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, realpath, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setup } from '../src/setup'
import { init } from '../src/init'
import { chooseDestination } from '../src/destination'
import { workCommand } from '../src/work'
import { wizard, type Question } from '../src/wizard'

vi.mock('../src/learnings', async original => ({ ...await original<typeof import('../src/learnings')>(), verifyKnowledge: async () => {}, recall: async () => [] }))
vi.mock('../src/memory', async original => ({ ...await original<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))

test.each([false, true])('una interfaz alternativa respeta la confirmación %s', async apply => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-wizard-'))
  const notes: string[] = []
  const ui = wizard({
    note: message => notes.push(message),
    async ask(q: Question) {
      if (q.kind === 'select') return q.options.some(o => o.value === 'libre') ? 'libre' : 'current'
      if (q.kind === 'multiselect') return q.required ? ['codex'] : []
      if (q.kind === 'text') return ''
      expect(notes.join('\n')).toContain('.nexo/config.yaml')
      expect(await readdir(root)).toEqual([])
      return apply
    }
  })
  try {
    if (apply) expect(await init(root, ui)).toBe('Nexo está listo.\nAbrí Codex en la carpeta «' + await realpath(root) + '» y pedile «auditá QA-123».')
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

test.each([true, false])('QA funcional crea o elige una carpeta sin Git (interfaz gráfica: %s)', async graphical => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-libre-destination-'))
  try {
    const root = join(temp, 'inicio'), parent = join(temp, 'Mis proyectos QA')
    await mkdir(root)
    await mkdir(parent)
    const target = join(await realpath(parent), 'QA manual')
    const notes: string[] = []
    const flow = (action: 'new' | 'existing', apply: boolean) => wizard({
      graphical, note: message => notes.push(message), async ask(q) {
        if (q.kind === 'select') {
          if (q.options.some(o => o.value === 'libre')) return 'libre'
          expect(q.options.map(o => o.value)).toEqual(['current', 'existing', 'new'])
          expect(notes.join(' ')).toContain('historias, casos, hallazgos, resultados y avances')
          return action
        }
        if (q.kind === 'multiselect') return q.required ? ['codex'] : []
        if (q.kind === 'text') {
          if (q.message.includes('Cómo se llama')) return 'QA manual'
          if (q.message.includes('carpeta querés utilizar') || q.message.includes('Dónde querés crearlo')) {
            expect(q.browseFolders).toBe(true)
            return action === 'new' ? parent : target
          }
          return ''
        }
        expect(await readdir(root)).toEqual([])
        if (action === 'new') expect(await readdir(parent)).toEqual([])
        return apply
      }
    })
    await expect(init(root, flow('new', false))).rejects.toThrow('cancelada')
    expect(await readdir(parent)).toEqual([])
    const message = await init(root, flow('new', true))
    expect(message).toContain(target)
    expect(await readdir(root)).toEqual([])
    const contents = await readdir(target)
    expect(contents).toContain('.nexo')
    for (const unwanted of ['.git', 'package.json', 'tests', 'pytest.ini']) expect(contents).not.toContain(unwanted)
    await writeFile(join(target, 'QA-123.md'), '# Consulta\n## Criterios de aceptación\n- Mostrar el total')
    const story = JSON.parse(await workCommand(['start', 'local', 'QA-123.md'], target))
    expect(story.path).toContain('.nexo/stories/')
    expect(await readFile(join(target, story.path), 'utf8')).toContain('Mostrar el total')
    expect(JSON.parse(await workCommand(['resume', story.key], target)).key).toBe(story.key)
    await expect(init(root, flow('existing', true))).rejects.toThrow('ya está configurada')
    expect(await readFile(join(target, story.path), 'utf8')).toContain('Mostrar el total')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('QA funcional usa otra carpeta existente y conserva sus archivos', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-libre-existing-'))
  try {
    const start = join(temp, 'inicio'), target = join(temp, 'QA existente')
    await mkdir(start)
    await mkdir(target)
    await writeFile(join(target, 'notas.txt'), 'Notas del QA')
    const ui = wizard({ graphical: true, note() {}, async ask(q) {
      if (q.kind === 'select') return q.options.some(o => o.value === 'libre') ? 'libre' : 'existing'
      if (q.kind === 'multiselect') return q.required ? ['codex'] : []
      if (q.kind === 'text') {
        if (q.message.includes('carpeta querés utilizar')) {
          expect(q.browseFolders).toBe(true)
          return target
        }
        return ''
      }
      expect(await readdir(target)).toEqual(['notas.txt'])
      return true
    } })
    expect(await init(start, ui)).toContain(await realpath(target))
    expect(await readFile(join(target, 'notas.txt'), 'utf8')).toBe('Notas del QA')
    expect(await readdir(start)).toEqual([])
    expect(await readdir(target)).not.toContain('.git')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('setup permite cancelar el refresco pendiente sin cambiar el inventario original', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-refresco-'))
  try {
    await init(root, wizard({ note() {}, async ask(q) {
      if (q.kind === 'select') return q.options.some(o => o.value === 'libre') ? 'libre' : 'current'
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
