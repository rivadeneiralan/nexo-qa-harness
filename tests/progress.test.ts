import { expect, test } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { progress } from '../src/progress'
import { saveSnapshot, workContext } from '../src/work'
test('retoma decisiones y bloqueos resueltos sin Engram ni historial del host', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-progress-'))
  try {
    const { key } = await saveSnapshot(root, ['jira', 'fixture', 'QA-123'], { origin: 'jira', id: 'QA-123' }, {})
    const { revision } = await workContext(root, key)
    const path = '.nexo/stories/' + key + '/'
    const entry = { id: 'db', kind: 'bloqueo', state: 'abierto', detail: 'Falta QA_DB', source: 'inventario', next: 'Configurá QA_DB localmente', revision }
    await progress(root, path, revision, entry)
    await progress(root, path, revision, { ...entry, state: 'resuelto', detail: 'Consulta autorizada verificada', next: 'Ejecutá C2' })
    const state = await workContext(root, 'QA-123')
    expect(state.progress.next).toBe('Ejecutá C2')
    expect((await progress(root, path, revision)).current).toHaveLength(1)
    await expect(progress(root, path, revision, { ...entry, revision: 'vieja' })).rejects.toThrow('revision')
  } finally { await rm(root, { recursive: true, force: true }) }
})
