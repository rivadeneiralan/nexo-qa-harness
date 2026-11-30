import { expect, test } from 'vitest'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { prepare, score, compare } from '../benchmark/run.mjs'

test('compara observaciones trazables sin completar el consumo ausente', async () => {
  const prepared = await prepare('review')
  const root = await mkdtemp(join(tmpdir(), 'nexo-observacion-'))
  try {
    expect(await readdir(prepared.directory)).not.toContain('suite.json')
    execFileSync(process.execPath, ['--test', 'envio.test.mjs'], { cwd: prepared.directory })
    const run = { case: 'review', fingerprint: prepared.fingerprint, workflow: 'chat',
      host: 'sintético', hostVersion: '1', permissions: 'lectura', conditions: 'fixture',
      agents: [{ role: 'principal', model: null, effort: null, inputTokens: null, outputTokens: null }],
      started: '2026-01-01T00:00:00Z', finished: '2026-01-01T00:00:03Z', corrections: 0,
      evidence: ['original.txt'], findings: [{ id: 'comparacion-estricta', evidence: 0 }, { id: 'inventado', evidence: 0 }] }
    await writeFile(join(root, 'original.txt'), 'Observación sintética para probar el evaluador.')
    const a = join(root, 'a.json'), b = join(root, 'b.json')
    await writeFile(a, JSON.stringify(run))
    await writeFile(b, JSON.stringify({ ...run, workflow: 'nexo' }))
    const [result] = await compare([a, b])
    expect(result).toMatchObject({ precision: 0.5, recall: 0.5, seconds: 3, quota: null,
      falseNegatives: ['cobertura-no-prueba-igualdad'], falsePositives: ['inventado'] })
    await writeFile(b, JSON.stringify({ ...run, permissions: 'escritura' }))
    await expect(compare([a, b])).rejects.toThrow('permisos')
    await writeFile(b, JSON.stringify({ ...run, evidence: [] }))
    await expect(score(b)).rejects.toThrow('evidencia')
  } finally {
    await rm(prepared.directory, { recursive: true, force: true })
    await rm(root, { recursive: true, force: true })
  }
})
