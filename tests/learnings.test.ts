import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { learn, recall } from '../src/learnings'
import { saveSnapshot, workContext } from '../src/work'
test('recupera por dominio, detecta discrepancias y limita hechos al proyecto confirmado', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-learn-'))
  try {
    await mkdir(join(root, 'otro'))
    await writeFile(join(root, 'reglas.md'), 'El cobro exige zona.')
    const fact = { id: 'zona', topic: 'pagos', source: 'reglas.md', text: 'El cobro exige zona.', confirmed: true, shareable: true }
    await learn(root, fact)
    await expect(learn(root, { ...fact, text: 'token=privado' })).rejects.toThrow('privados')
    await expect(learn(root, { ...fact, source: '../reglas.md' })).rejects.toThrow()
    expect(await recall(join(root, 'otro'), ['pagos'])).toEqual([])
    expect(await recall(root, ['ventas'])).toEqual([])
    const { key } = await saveSnapshot(root, ['jira', 'fixture', 'QA-10'], { origin: 'jira', id: 'QA-10', metadata: { labels: ['pagos'] } }, {})
    expect((await workContext(root, key, 'test-design')).antecedents[0]).toMatchObject({ topic: 'pagos', source: 'reglas.md' })
    await writeFile(join(root, 'reglas.md'), 'Ahora la zona es opcional.')
    expect((await recall(root, ['pagos']))[0].status).toContain('discrepancia')
    await learn(root, { ...fact, text: 'Zona opcional.' })
    expect((await recall(root, ['pagos']))[0].text).toBe('Zona opcional.')
  } finally { await rm(root, { recursive: true, force: true }) }
})
