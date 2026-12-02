vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, vi } from 'vitest'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { delegation } from '../src/agents'
import { catalogUrl } from '../src/activities'
test('retoma casos, registra el runner real y limita la automatización a la selección', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-runner-'))
  try {
    await mkdir(join(root, '.nexo'))
    const configure = (mode: string) => writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode, assistants: ['claude'] }))
    await configure('adopt')
    await writeFile(join(root, '.nexo/activities.yaml'), await readFile(catalogUrl))
    await writeFile(join(root, 'fixtures.mjs'), 'export const productos = ["Mate"]')
    await writeFile(join(root, 'buscar.mjs'), 'export const buscar = (lista, q) => lista.filter(p => p.includes(q))')
    const identity = ['local', 'buscar.md']
    const ticket = await saveSnapshot(root, identity, { origin: 'buscar.md', criteria: ['Buscar sin distinguir mayúsculas'] }, 'Buscar')
    const { revision } = await workContext(root, ticket.key)
    const change = (action: string, id: string, fields = {}) => validation(root, ticket.key, action, { revision, id, ...fields })
    for (const id of ['exacta', 'minusculas', 'pendiente', 'bloqueo'])
      await change('plan', id, { criterion: 'criterio 1', expected: 'Mate', preparation: 'fixtures.mjs' })
    await expect(change('observe', 'exacta', { status: 'PASS' })).rejects.toThrow('ejecución observada')
    await change('block', 'bloqueo', { reason: 'Falta acceso al dispositivo.' })
    const module = 'import { productos } from "./fixtures.mjs"; import { buscar } from "./buscar.mjs";'
    for (const [id, query] of [['exacta', 'Mate'], ['minusculas', 'mate']]) {
      const observed = execFileSync(process.execPath, ['--input-type=module', '-e', module + 'console.log(JSON.stringify(buscar(productos, process.argv[1])))', query], { cwd: root, encoding: 'utf8' }).trim()
      const evidence = id + '.json'
      await writeFile(join(root, evidence), observed)
      await change('observe', id, { status: observed === '["Mate"]' ? 'PASS' : 'FAIL', source: 'execution',
        authorizedTestEnvironment: true, environment: 'fixture temporal', tool: 'Node', observed, evidence })
    }
    const state = await validation(root, ticket.key)
    expect(state.cases?.map(c => c.status)).toEqual(['PASS', 'FAIL', 'pendiente', 'bloqueado'])
    await expect(delegation(['test-automation', ticket.key], root)).rejects.toThrow('Elegí')
    await change('select', 'exacta', { selected: true })
    expect(JSON.parse(await delegation(['test-automation', ticket.key], root)).selectedCases).toEqual(['exacta'])
    await writeFile(join(root, 'exacta.test.mjs'), module + 'import assert from "node:assert/strict"; import test from "node:test"; test("exacta", () => assert.deepEqual(buscar(productos, "Mate"), ["Mate"]));')
    expect(spawnSync(process.execPath, ['--test', 'exacta.test.mjs'], { cwd: root }).status).toBe(0)
    const reviewer = JSON.parse(await delegation(['automation-review', ticket.key], root))
    expect(reviewer.references).toContain(state.path)
    await configure('libre')
    await expect(change('select', 'exacta', { selected: true })).rejects.toThrow('QA funcional')
    await saveSnapshot(root, identity, { origin: 'buscar.md', criteria: ['Búsqueda exacta'] }, 'Cambio')
    expect((await validation(root, ticket.key)).previous).toBe(4)
    await expect(change('select', 'exacta', { selected: false })).rejects.toThrow('revisión')
  } finally { await rm(root, { recursive: true, force: true }) }
})
