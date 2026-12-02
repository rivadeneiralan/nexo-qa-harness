vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { expect, test, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { saveSnapshot, workContext, workCommand } from '../src/work'
test('retoma una revisión por identidad y preserva el material de trabajo anterior', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-work-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex]\n')
    const story = { origin: 'jira', id: 'QA-1' }
    const a = await saveSnapshot(root, ['jira', 'a', 'QA-1'], story, { key: 'QA-1' })
    const b = await saveSnapshot(root, ['jira', 'b', 'QA-1'], story, { key: 'QA-1' })
    expect(a.key).not.toBe(b.key)
    const first = await workContext(root, a.key, 'automation-review')
    expect(first.references).toContain(a.path)
    const evidence = first.references.find(path => path.endsWith('evidencias.md'))!
    await writeFile(join(root, evidence), 'resultado original')
    const next = await saveSnapshot(root, ['jira', 'a', 'QA-1'], { ...story, title: 'Cambio' }, { key: 'QA-1', summary: 'Cambio' })
    expect(next.changed).toEqual(['title'])
    expect(JSON.parse(await readFile(join(root, a.path), 'utf8')).story.title).toBeUndefined()
    expect(await readFile(join(root, evidence), 'utf8')).toBe('resultado original')
    expect(JSON.parse(await workCommand(['resume', a.key], root)).references).toContain(next.path)
    expect((await workContext(root, b.key)).references).toContain(b.path)
    expect((await workContext(root, a.key, 'test-design')).references).not.toContain(evidence)
    await expect(workCommand(['start', 'local', '../afuera'], root)).rejects.toThrow('Ruta')
    await expect(workContext(root, '../otro')).rejects.toThrow()
    execFileSync('git', ['init', '-q'], { cwd: root })
    expect(execFileSync('git', ['check-ignore', a.path], { cwd: root, encoding: 'utf8' }).trim()).toBe(a.path)
  } finally { await rm(root, { recursive: true, force: true }) }
})
