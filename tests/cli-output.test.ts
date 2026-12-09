import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, vi } from 'vitest'
import * as install from '../src/install'
import { progressUpdate } from '../src/progress'
import { saveSnapshot, workContext } from '../src/work'

async function fixture(root: string) {
  await mkdir(join(root, '.nexo'))
  await writeFile(join(root, '.nexo/config.yaml'), 'mode: adopt\nassistants: [codex]')
  const { key } = await saveSnapshot(root, ['local', 'demo'], { origin: 'local', id: 'QA-1', criteria: ['Precio'], criterionIds: ['AC-1'] }, 'precio')
  const { revision } = await workContext(root, key)
  const cli = (args: string[], input?: unknown) => execFileSync(process.execPath,
    ['--require', resolve('tests/fixtures/engram.cjs'), resolve('dist/cli.js'), ...args],
    { cwd: root, input: input === undefined ? '' : JSON.stringify(input), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
  const event = { revision, id: 'Q-01', kind: 'pregunta', state: 'abierta', detail: '¿Qué precio?', source: 'AC-1', next: 'Consultar al QA.' }
  const finding = { revision, id: 'H-01', kind: 'código', criterion: 'AC-1', severity: 'media', detail: 'Precio vacío.', source: 'precio.ts', impact: 'Impide confirmar.', action: 'Revisar el total.' }
  return { cli, event, finding, key, revision, dir: join(root, '.nexo/stories', key) }
}

test('las escrituras responden con el cambio guardado y permiten consultar el detalle completo', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-salidas-'))
  try {
    const { cli, event, finding } = await fixture(root)
    const record = ['work', 'record', 'QA-1']
    expect(JSON.parse(cli(record, event))).toEqual({ saved: event.id, state: 'abierta', open: 1, next: event.next })
    expect(JSON.parse(cli([...record, '--full'], event)).current).toEqual([event])
    const audit = ['audit', 'QA-1', 'finding']
    for (let i = 1; i <= 6; i++) {
      const output = cli(audit, { ...finding, id: 'H-' + i })
      expect(Buffer.byteLength(output)).toBeLessThan(300)
      expect(JSON.parse(output)).toEqual({ saved: 'H-' + i, kind: 'código', severity: 'media', findings: i, next: 'nexo audit QA-1 summary' })
    }
    const criterion = { ...finding, kind: 'criterio', conclusion: 'Cumple' }
    expect(JSON.parse(cli(audit, criterion))).toMatchObject({ conclusion: 'Cumple', findings: 6 })
    expect(cli([...audit, '--full'], criterion)).toBe(cli(['audit', 'QA-1', 'summary']))
  } finally { await rm(root, { recursive: true, force: true }) }
}, 30000)

test('valida el lote completo antes de guardar avances, hallazgos o casos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-lote-'))
  try {
    const { cli, event, finding, dir, revision } = await fixture(root)
    const ids = ['A', 'B', 'C', 'D', 'E']
    const plan = { revision, criterion: 'AC-1', expected: 'Muestra el precio.' }
    for (const [command, file, row, invalid] of [
      [['work', 'record', 'QA-1'], 'progreso.json', event, { state: 'desconocido' }],
      [['audit', 'QA-1', 'finding'], 'hallazgos.json', finding, { severity: 'desconocida' }],
      [['validate', 'QA-1', 'plan'], 'validaciones.json', plan, { expected: '' }]
    ] as const) {
      const rows = ids.map(id => ({ ...row, id }))
      expect(JSON.parse(cli([...command], rows)).saved).toEqual(ids)
      const path = join(dir, file)
      const before = await readFile(path)
      expect(JSON.parse(before.toString())).toHaveLength(5)
      const next = rows.map(r => ({ ...r, id: 'nuevo-' + r.id }))
      expect(() => cli([...command], [next[0], next[1], { ...next[2], ...invalid }])).toThrow('Elemento 3:')
      expect(await readFile(path)).toEqual(before)
      expect(() => cli([...command], [null])).toThrow('Elemento 1:')
      expect(() => cli([...command], [])).toThrow('al menos un objeto')
    }
    const record = ['work', 'record', 'QA-1']
    expect(JSON.parse(cli(record, [{ ...event, id: 'A' }])).saved).toEqual(['A'])
    const changed = { ...event, id: 'A', next: 'Revisar A primero.' }
    expect(JSON.parse(cli(record, changed)).next).toBe(changed.next)
    const validation = ['validate', 'QA-1']
    const revised = { ...plan, id: 'A', steps: ['Consultar'], data: 'Pedido', technique: 'Límites' }
    const full = JSON.parse(cli([...validation, 'revise', '--full'], [revised, { ...revised, expected: 'Nuevo total' }]))
    expect(full).toEqual({ revision, id: 'A', path: expect.stringContaining('validaciones.json') })
    expect(JSON.parse(cli(validation)).cases[0].history).toHaveLength(2)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 30000)

test('resume y start acotan el inventario sin cambiar el contexto ni las etapas completas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-retomar-'))
  try {
    const { cli, key, revision, dir, event } = await fixture(root)
    cli(['memory', 'enable'])
    const clones = Array.from({ length: 50 }, (_, i) => ({ id: i.toString(16).padStart(64, '0'), path: join(root, 'repo-' + i), branches: [], refs: [], remotes: [] }))
    await mkdir(join(root, '.nexo/local'), { recursive: true })
    await writeFile(join(root, '.nexo/local/inventory.json'), JSON.stringify({ roots: [root], clones, warnings: [], order: [], exceptions: {} }))
    const target = { repo: clones[0].id, ref: 'refs/remotes/origin/qa', sha: 'f'.repeat(40), changes: ['a'.repeat(40), 'b'.repeat(40)] }
    await writeFile(join(dir, 'stages.json'), JSON.stringify({ [revision]: { first: [target] } }))
    cli(['work', 'record', key], [event, { ...event, id: 'Q-02', state: 'resuelta' }])
    const output = cli(['work', 'resume', key])
    expect(Buffer.byteLength(output)).toBeLessThan(5000)
    const compact = JSON.parse(output)
    expect(compact.progress.open).toEqual([event])
    expect(compact.progress.closed).toBe(1)
    expect(compact.stageRecord.first).toEqual([{ ...target, changes: 2 }])
    expect(compact.discovery.product).toEqual({ available: 50, pendingOrder: 50, pendingMap: 50, pendingBindings: 0, detail: 'nexo repos map' })
    const full = JSON.parse(cli(['work', 'resume', key, '--full']))
    const original = await workContext(root, key)
    expect(full).toMatchObject(JSON.parse(JSON.stringify(original)))
    expect(full.discovery.product.pendingOrder).toEqual(clones.map(c => c.id))
    await writeFile(join(root, 'otra.md'), '# Otra historia')
    const start = ['work', 'start', 'local', 'otra.md']
    expect(JSON.parse(cli(start)).discovery.product).toEqual(compact.discovery.product)
    expect(JSON.parse(cli([...start, '--full'])).discovery.product).toEqual(full.discovery.product)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 30000)

test('story proyecta criterios y comentarios sin modificar el snapshot ni su huella', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-historia-'))
  try {
    const { cli } = await fixture(root)
    const body = '📅'.repeat(201)
    const story = { origin: 'jira', id: 'QA-2', title: 'Fecha', criterionIds: ['AC-5'], criteria: ['Mostrar calendario'], comments: [{ id: '7', body }] }
    const { path } = await saveSnapshot(root, ['jira', 'qa.example', story.id], story, { fields: { raw: 'origen' } })
    const file = join(root, path)
    const before = await readFile(file)
    const args = ['work', 'story', story.id]
    const compact = JSON.parse(cli(args))
    expect(compact).toEqual({ id: story.id, title: story.title, criterionIds: story.criterionIds, criteria: story.criteria, comments: [{ id: '7', resumen: '📅'.repeat(200) }] })
    expect(JSON.parse(cli([...args, '--full']))).toEqual(JSON.parse(before.toString()))
    expect(await readFile(file)).toEqual(before)
    await writeFile(file, before.toString().replace('origen', 'cambio'))
    expect(() => cli(args)).toThrow('revisión cambió')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('las vistas vigentes proyectan el último intento y el último avance por ID', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-vigente-'))
  try {
    const { cli, key, event, dir, revision } = await fixture(root)
    const validate = ['validate', key]
    const design = { revision, criterion: 'AC-1', data: 'Pedido local', steps: ['Consultar'], technique: 'Límites' }
    cli([...validate, 'design'], [{ ...design, id: 'A', expected: '10' }, { ...design, id: 'B', question: '¿Con IVA?' }])
    cli([...validate, 'block'], { revision, id: 'A', reason: 'Falta acceso' })
    cli([...validate, 'revise'], { ...design, id: 'A', expected: '12' })
    const observation = { revision, id: 'A', status: 'PASS', source: 'execution', authorizedTestEnvironment: true, environment: 'qa', tool: 'runner', observed: '12', evidence: 'precio.txt' }
    cli([...validate, 'observe'], [{ ...observation, status: 'FAIL' }, observation])
    cli(['work', 'record', key], [event, { ...event, state: 'resuelta' }, { ...event, id: 'Q-02' }])
    const persisted = () => Promise.all(['validaciones.json', 'progreso.json'].map(name => readFile(join(dir, name))))
    const before = await persisted()
    expect(JSON.parse(cli([...validate, '--latest']))).toEqual({ revision, cases: [
      { id: 'A', criterion: 'AC-1', expected: '12', status: 'PASS', history: 1, last: { status: 'PASS', date: expect.any(String), environment: 'qa', observed: '12', evidence: 'precio.txt' } },
      { id: 'B', criterion: 'AC-1', question: '¿Con IVA?', status: 'pendiente', last: null }
    ] })
    const progress = ['work', 'progress', key]
    expect(JSON.parse(cli(progress))).toEqual([{ ...event, state: 'resuelta' }, { ...event, id: 'Q-02' }])
    expect(JSON.parse(cli([...progress, '--open']))).toEqual([{ ...event, id: 'Q-02' }])
    expect(await persisted()).toEqual(before)
  } finally { await rm(root, { recursive: true, force: true }) }
}, 20000)

test('cinco avances se persisten juntos con un único plan de escritura', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-escritura-'))
  try {
    const { event, key, revision } = await fixture(root)
    const directory = '.nexo/stories/' + key + '/'
    const write = vi.spyOn(install, 'applyPlan')
    try {
      await progressUpdate(root, directory, revision, Array.from({ length: 5 }, (_, i) => ({ ...event, id: 'Q-' + i })))
      expect(write).toHaveBeenCalledTimes(1)
      const files = write.mock.calls[0][1]
      expect([...files.keys()]).toEqual([directory + 'progreso.json'])
      expect(JSON.parse(files.get(directory + 'progreso.json')!.toString())).toHaveLength(5)
    } finally { write.mockRestore() }
  } finally { await rm(root, { recursive: true, force: true }) }
})
