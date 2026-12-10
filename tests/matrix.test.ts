import { expect, test } from 'vitest'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { auditReport } from '../src/report'
test('diseño conserva identidad al refinar casos y cubre una conjunción de tres atributos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-matrix-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: adopt\nassistants: [codex]')
    const { key } = await saveSnapshot(root, ['local', 'regla'], { origin: 'local', criteria: ['Tres atributos'], criterionIds: ['AC-1'] }, 'regla')
    const { revision } = await workContext(root, key)
    const row = { revision, criterion: 'AC-1', technique: 'Tabla de decisión', steps: ['Solicitar beneficio'] }
    for (const data of ['111', '011', '101', '110']) await validation(root, key, 'design', { ...row, id: 'C' + data, data, expected: data === '111' ? 'Aplicar' : 'Excluir' })
    const ambiguous = { ...row, id: 'C0', data: 'Sin zona', question: '¿Acepta zona vacía?' }
    await validation(root, key, 'design', ambiguous)
    await expect(validation(root, key, 'observe', ambiguous)).rejects.toThrow('Antes de ejecutar C0, confirmá el resultado esperado. ¿Acepta zona vacía?')
    expect(await auditReport(root, key)).toContain('Pendientes · C0 · ¿Acepta zona vacía?')
    await validation(root, key, 'revise', { ...row, id: 'C0', data: 'Sin zona', expected: 'Rechazar' })
    await validation(root, key, 'select', { revision, id: 'C0', selected: true })
    await validation(root, key, 'link', { revision, id: 'C0', automation: 'beneficio.test.ts' })
    const current = await validation(root, key)
    expect(current.cases).toHaveLength(5)
    expect(current.cases?.at(-1)).toMatchObject({ automation: 'beneficio.test.ts', history: [{ question: '¿Acepta zona vacía?' }] })
    expect((await validation(root, key, 'matrix')).matrix).toContain('C110 | AC-1')
  } finally { await rm(root, { recursive: true, force: true }) }
})
