import { writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { compare, prepare } from '../benchmark/run.mjs'

test.each(['review', 'memory-followup'])('compara dos versiones de Nexo en el mismo flujo para %s', async id => {
  const input = await prepare(id)
  try {
    const run = { case: id, fingerprint: input.fingerprint, workflow: id.startsWith('memory-') ? 'unified-memory' : 'nexo',
      host: 'fixture', hostVersion: '1', permissions: 'lectura', conditions: 'misma historia',
      agents: [{ role: 'principal', model: 'fixture', effort: 'medio', inputTokens: null, outputTokens: null }],
      started: '2026-12-01T12:00:00Z', finished: '2026-12-01T12:00:01Z', corrections: 0, findings: [],
      evidence: [input.inputs[0]], context: { bytes: 120, queries: 2, repeatedReads: 1 } }
    const files = []
    for (const cliVersion of ['anterior', 'nueva']) {
      const path = join(input.directory, cliVersion + '.json')
      await writeFile(path, JSON.stringify({ ...run, cliVersion }))
      files.push(path)
    }
    const results = await compare(files)
    expect(results.map(r => r.cliVersion)).toEqual(['anterior', 'nueva'])
    expect(results[0].context).toEqual(run.context)
    await expect(compare([files[0], files[0]])).rejects.toThrow('versiones distintas')
  } finally { await rm(input.directory, { recursive: true, force: true }) }
})
