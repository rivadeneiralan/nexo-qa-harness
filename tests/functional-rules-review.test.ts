import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { recordWork, saveSnapshot, startStory, workContext } from '../src/work'
import { validation } from '../src/validation'
import { auditReport } from '../src/report'

vi.mock('../src/learnings', () => ({ recall: vi.fn(), verifyKnowledge: vi.fn() }))
let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nexo-rules-review-'))
  await mkdir(join(root, '.nexo'))
  await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex]\n')
})
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

async function start(id: string) {
  const file = id + '.md'
  await writeFile(join(root, file), '# ' + id)
  return startStory(root, ['local', file])
}
async function event(key: string, id: string, kind: string, state: string, additional = {}) {
  const { revision } = await workContext(root, key)
  return recordWork(root, key, { revision, id, kind, state, detail: 'Revisión de QA', source: 'QA', next: 'Continuar', ...additional })
}
const finish = (key: string) => event(key, 'functional-audit', 'actividad', 'completa')
const review = (key: string, confirmed = true) => event(key, 'functional-rules-review', 'aprendizaje', 'aprobada',
  { confirmed, functional_rules_reviewed: true })

test('recuerda todos los cierres pendientes y no las auditorías activas o anteriores a la mejora', async () => {
  const a = await start('QA-1')
  expect((await workContext(root, a.key)).functional_rules_reviewed).toBe(false)
  expect((await finish(a.key)).reminder).toContain('Nexo, lista las reglas funcionales de QA-1')
  const b = await start('QA-2')
  expect(b.rulesReminders).toHaveLength(1)
  expect(b.rulesReminders[0]).toContain('Nexo, lista las reglas funcionales de QA-1 para revisar cuales debemos incorporar, actualizar o retirar de Engram.')
  await finish(b.key)
  const active = await start('QA-3')
  await event(active.key, 'functional-audit', 'actividad', 'en curso')
  const legacy = await start('QA-4')
  const path = join(root, '.nexo/stories', legacy.key, 'historial.json')
  const history = JSON.parse(await readFile(path, 'utf8'))
  delete history.at(-1).functional_rules_reviewed
  await writeFile(path, JSON.stringify(history))
  await finish(legacy.key)
  expect((await workContext(root, legacy.key)).functional_rules_reviewed).toBeUndefined()
  const next = await start('QA-5')
  expect(next.rulesReminders).toHaveLength(2)
  expect(next.rulesReminders.join()).toContain('Reglas funcionales pendientes - QA-2')
  expect(next.rulesReminders.join()).not.toMatch(/QA-[34]/)
  await review(a.key)
  expect((await start('QA-6')).rulesReminders).toEqual([expect.stringContaining('QA-2')])
  await review(b.key)
  expect((await start('QA-7')).rulesReminders).toEqual([])
})

test('sugiere revisión con todo PASS o cierre explícito y exige confirmación completa', async () => {
  const { key } = await start('QA-8')
  const { revision } = await workContext(root, key)
  await validation(root, key, 'plan', { revision, id: 'C1', criterion: 'Demo', expected: 'Visible' })
  await validation(root, key, 'observe', { revision, id: 'C1', status: 'PASS', source: 'execution', authorizedTestEnvironment: true,
    environment: 'qa', tool: 'runner', observed: 'Visible', evidence: 'demo.txt' })
  expect(await auditReport(root, key)).toContain('Reglas funcionales pendientes - QA-8')
  expect((await start('QA-81')).rulesReminders).toEqual([expect.stringContaining('QA-8')])
  await event(key, 'functional-audit', 'actividad', 'en curso')
  expect((await start('QA-82')).rulesReminders).toEqual([])
  await finish(key)
  await expect(review(key, false)).rejects.toThrow('revisión completa')
  await expect(event(key, 'functional-rules-review', 'aprendizaje', 'aprobada', {
    revision: 'anterior', confirmed: true, functional_rules_reviewed: true
  })).rejects.toThrow('revision')
  expect((await workContext(root, key)).functional_rules_reviewed).toBe(false)
  await event(key, 'R-01', 'aprendizaje', 'propuesta')
  await expect(review(key)).rejects.toThrow('revisión completa')
  await event(key, 'R-01', 'aprendizaje', 'postergada')
  await expect(review(key)).rejects.toThrow('revisión completa')
  expect((await workContext(root, key)).functional_rules_reviewed).toBe(false)
  await event(key, 'R-01', 'aprendizaje', 'rechazada')
  await review(key)
  expect((await workContext(root, key)).functional_rules_reviewed).toBe(true)
  expect(await auditReport(root, key)).not.toContain('Reglas funcionales pendientes')
  await writeFile(join(root, 'QA-8.md'), '# QA-8\nNuevos requisitos')
  await startStory(root, ['local', 'QA-8.md'])
  expect((await workContext(root, key)).functional_rules_reviewed).toBe(false)
  expect((await start('QA-9')).rulesReminders).toEqual([])
})

test('conserva la confirmación ante cambios no funcionales y no inventa delegaciones', async () => {
  const identity = ['jira', 'demo', 'QA-10']
  const story = { origin: 'jira', id: 'QA-10', metadata: { status: 'Abierta' } }
  const { key } = await saveSnapshot(root, identity, story, {})
  await finish(key)
  await review(key)
  await saveSnapshot(root, identity, { ...story, metadata: { status: 'Lista' } }, {})
  expect((await workContext(root, key)).functional_rules_reviewed).toBe(true)
  expect(await auditReport(root, key)).toContain('No hay delegaciones registradas')
  await event(key, 'DELEG-finding-review-1', 'actividad', 'completa')
  expect(await auditReport(root, key)).toContain('Subagentes registrados:')
})

test('los recordatorios no cruzan proyectos ni ejecutan búsquedas de memoria', async () => {
  const { key } = await start('QA-11')
  await finish(key)
  const other = join(root, 'otro')
  await mkdir(join(other, '.nexo'), { recursive: true })
  await writeFile(join(other, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex]\n')
  await writeFile(join(other, 'QA-12.md'), '# QA-12')
  expect((await startStory(other, ['local', 'QA-12.md'])).rulesReminders).toEqual([])
  expect((await start('QA-13')).rulesReminders).toHaveLength(1)
})
