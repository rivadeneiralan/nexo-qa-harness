vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { capabilitiesCommand } from '../src/capabilities'
import { contextStatus, confirmContext } from '../src/context'
import { saveSnapshot, workContext } from '../src/work'

test('actualiza indicios, conserva el contexto confirmado y entrega referencias acotadas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'context-'))
  try {
    for (const dir of ['.nexo/context', 'tests/helpers']) await mkdir(join(root, dir), { recursive: true })
    const write = (name: string, body: string) => writeFile(join(root, name), body)
    await write('.nexo/config.yaml', 'mode: adopt\nassistants: [codex]')
    await write('tests/helpers/orders-client.ts', 'export const connect = () => process.env.QA_DB')
    await write('.env.example', 'QA_DB=\nQA_ROLE=\n')
    await write('.env', 'QA_DB=synthetic-private-value')
    const first = await capabilitiesCommand([], root)
    expect(first).not.toContain('synthetic-private-value')
    expect(JSON.parse(first).configuration).toMatchObject({ missing: ['QA_ROLE'], connection: 'sin verificar' })
    expect(first).toContain('tests/helpers/orders-client.ts')
    await write('.nexo/context/project.md', 'Dominio de pedidos confirmado por el QA.')
    await write('.nexo/context/testing.md', 'Usar el cliente de pedidos.')
    await confirmContext(root)
    await write('.env', 'QA_DB=synthetic-private-value\nQA_ROLE=qa')
    expect(JSON.parse(await capabilitiesCommand([], root)).configuration.missing).toEqual([])
    expect(await contextStatus(root)).toBe('Contexto confirmado.')
    const story = await saveSnapshot(root, ['local', 's.md'], { origin: 's.md' }, 'fixture')
    for (const activity of ['functional-audit', 'requirements-review', 'test-design', 'functional-validation', 'test-automation']) {
      const packet = await workContext(root, story.key, activity)
      expect(packet.references).toContain('.nexo/context/testing.md')
      expect(JSON.stringify(packet)).not.toContain('synthetic-private-value')
    }
  } finally { await rm(root, { recursive: true, force: true }) }
})
