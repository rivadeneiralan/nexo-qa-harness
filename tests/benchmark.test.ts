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

test('prepara y compara los mismos tres repos con delegación auto y off', async () => {
  const off = await prepare('delegation-off')
  const auto = await prepare('delegation-auto')
  try {
    expect(off.fingerprint).toBe(auto.fingerprint)
    for (const name of ['api', 'bff', 'web']) {
      const message = execFileSync('git', ['log', '-1', '--format=%s', 'refs/remotes/origin/qa'],
        { cwd: join(auto.directory, 'repos', name), encoding: 'utf8' })
      expect(message).toContain('QA-731')
    }
    const paths = []
    for (const item of [off, auto]) {
      const agents = [{ role: 'principal', model: 'fixture', effort: 'medio', inputTokens: 30, outputTokens: 8 }]
      if (item === auto) agents.push({ ...agents[0], role: 'finding-review', model: 'fixture-revisor' })
      const path = join(item.directory, 'observacion.json')
      await writeFile(path, JSON.stringify({ case: item.case, workflow: item.case, cliVersion: 'fixture', fingerprint: item.fingerprint,
        host: 'sintético', hostVersion: '1', permissions: 'lectura', conditions: 'fixture', agents,
        context: item === off ? { responseBytes: 95 } : { bytes: 150, queries: 3, repeatedReads: 0, responseBytes: 80 },
        started: '2026-05-01T12:00:00Z', finished: '2026-05-01T12:00:03Z', corrections: 0,
        findings: [{ id: 'C-03-descartado', evidence: 0 }], evidence: ['observaciones.md'] }))
      paths.push(path)
    }
    const [baseline, delegated] = await compare(paths)
    expect(baseline.hits).toEqual(['C-03-descartado'])
    expect(baseline.context).toEqual({ responseBytes: 95 })
    expect(delegated.agents).toHaveLength(2)
    expect(delegated.context).toEqual({ bytes: 150, queries: 3, repeatedReads: 0, responseBytes: 80 })
  } finally {
    await rm(off.directory, { recursive: true, force: true })
    await rm(auto.directory, { recursive: true, force: true })
  }
}, 30000)

test('compara la entrega de memoria solo con perfiles y permisos equivalentes', async () => {
  const input = await prepare('memory-followup')
  try {
    const a = join(input.directory, 'primera.json'), b = join(input.directory, 'segunda.json')
    const run = { case: input.case, fingerprint: input.fingerprint, workflow: 'legacy-memory', host: 'fixture', hostVersion: '1',
      permissions: 'lectura', conditions: 'misma historia', agents: [{ role: 'principal', model: 'fixture', effort: 'medio', inputTokens: null, outputTokens: null }],
      started: '2026-12-01T12:00:00Z', finished: '2026-12-01T12:00:01Z', corrections: 0, findings: [],
      evidence: ['decision.md'], context: { bytes: 120, queries: 2, repeatedReads: 1 } }
    await writeFile(a, JSON.stringify(run))
    const after = { ...run, workflow: 'unified-memory', context: { bytes: 131, queries: 1, repeatedReads: 0 } }
    await writeFile(b, JSON.stringify(after))
    expect((await compare([a, b]))[1]).toMatchObject({ context: after.context, recall: 0, quota: null })
    await writeFile(b, JSON.stringify({ ...after, host: 'otro' }))
    await expect(compare([a, b])).rejects.toThrow('host')
    await writeFile(b, JSON.stringify({ ...after, context: {} }))
    await expect(score(b)).rejects.toThrow('bytes')
  } finally { await rm(input.directory, { recursive: true, force: true }) }
})
