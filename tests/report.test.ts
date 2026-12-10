import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { auditReport } from '../src/report'
test('ordena impactos y ofrece acciones según ejecuciones y casos pendientes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-report-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: adopt\nassistants: [claude]')
    const { key } = await saveSnapshot(root, ['local', 'demo'], { origin: 'local', criteria: ['Precio'], criterionIds: ['AC-1'] }, 'demo')
    const { revision } = await workContext(root, key)
    const row = { revision, criterion: 'AC-1', technique: 'Límites', data: '1', expected: '10', steps: ['Ver precio'] }
    for (const id of ['A', 'B', 'C', 'D']) await validation(root, key, 'design', { ...row, id, layer: 'frontend' })
    for (const [id, status] of [['A', 'PASS'], ['B', 'FAIL']]) await validation(root, key, 'observe', { id, revision, status, source: 'execution', authorizedTestEnvironment: true, environment: 'fixture', tool: 'runner', observed: 'dato', evidence: 'salida' })
    await validation(root, key, 'block', { id: 'D', revision, reason: 'Sin acceso' })
    const finding = { revision, criterion: 'AC-1', detail: 'Precio incorrecto.', source: 'fuente-privada', impact: 'Afecta el cobro.', action: 'Revisá la regla.' }
    await auditReport(root, key, { ...finding, id: 'F1', kind: 'hipótesis', severity: 'baja' })
    const report = await auditReport(root, key, { ...finding, id: 'F2', kind: 'observado', caseId: 'B', severity: 'alta' })
    expect(report).toContain('2 de 4')
    expect(report).toContain('Revisión · ' + revision)
    expect(report).toContain('| AC-1 | Precio | Indeterminado | Sin conclusión registrada. |')
    expect(report).toContain('| F2 | alta | observado | Precio incorrecto. | Afecta el cobro. | Revisá la regla. | AC-1 | B |')
    expect(report).toContain('Bloqueado · D · Sin acceso')
    expect(report).toContain('validaciones.json')
    expect(report).toContain('hallazgos.json')
    for (const s of ['| A | PASS | 10 | dato | fixture |', '| B | FAIL | 10 | dato | fixture |', 'Pendientes · C', 'Bloqueado · D', 'Chrome', 'automatizar', 'borrador']) expect(report).toContain(s)
    expect(report.indexOf('| F2 | alta | observado |')).toBeLessThan(report.indexOf('| F1 | baja |'))
    expect(report).toContain('| F2 | alta | observado |')
    expect(report).toContain('| F1 | baja |')
    expect(report).not.toContain('fuente-privada')
  } finally { await rm(root, { recursive: true, force: true }) }
})
