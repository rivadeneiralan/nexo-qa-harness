import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'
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
