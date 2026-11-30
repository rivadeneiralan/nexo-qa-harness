import { expect, test, vi } from 'vitest'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { memoryPlan } from '../src/memory'
import { applyPlan } from '../src/install'
vi.mock('node:child_process', { spy: true })
test('conserva otros servidores al activar y desactivar ambos hosts', async () => {
  vi.mocked(spawnSync).mockReturnValue({ status: 0, stdout: 'engram 1.2.3' } as ReturnType<typeof spawnSync>)
  const root = await mkdtemp(join(tmpdir(), 'nexo-mem-'))
  try {
    const path = join(root, '.mcp.json')
    const other = { command: 'local' }
    await writeFile(path, JSON.stringify({ mcpServers: { other } }))
    const plan = await memoryPlan(root, ['codex', 'claude'])
    expect(await readFile(path, 'utf8')).not.toContain('nexo-engram')
    await applyPlan(root, plan.files, plan.originals)
    expect((await memoryPlan(root, ['codex', 'claude'], plan.memory)).files.size).toBe(0)
    const off = await memoryPlan(root, ['codex', 'claude'], plan.memory, true)
    await applyPlan(root, off.files, off.originals)
    expect(JSON.parse(await readFile(path, 'utf8')).mcpServers).toEqual({ other })
    expect(JSON.parse(await readFile(join(root, '.engram/config.json'), 'utf8')).project_name).toBe(plan.memory.project)
    await writeFile(path, '{"mcpServers":{"nexo-engram":{"command":"ajeno"}}}')
    await expect(memoryPlan(root, ['claude'])).rejects.toThrow('existente')
  } finally { await rm(root, { recursive: true, force: true }) }
})
test('explica cómo continuar si Engram no responde con una versión', async () => {
  vi.mocked(spawnSync).mockReturnValue({ status: null } as ReturnType<typeof spawnSync>)
  await expect(memoryPlan('.', ['claude'])).rejects.toThrow('instalá Engram')
})
