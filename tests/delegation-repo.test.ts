import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { delegation } from '../src/agents'
import { auditCommand } from '../src/audit'
import { mapCommand } from '../src/component-map'
import { nativeFiles } from '../src/native'
import { applyPlan } from '../src/install'
import { configureInventory, loadInventory } from '../src/repo-inventory'
import { progress } from '../src/progress'
import { saveSnapshot } from '../src/work'

vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))

test('delega sólo el clon pedido, incluso un consumidor sin cambios en una auditoría de siete repos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-delegate-'))
  try {
    const products = join(root, 'productos')
    await mkdir(products)
    const files = await nativeFiles(['codex'], 'libre')
    files.set('.nexo/config.yaml', 'mode: libre\nassistants: [codex]')
    await applyPlan(root, files)
    for (const name of ['api', 'web', 'otro', 'a', 'b', 'c', 'd']) {
      const path = join(products, name)
      const git = (...args: string[]) => execFileSync('git', ['-C', path, '-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args])
      await mkdir(path)
      git('init', '-qb', 'qa')
      git('commit', '--allow-empty', '-qm', name === 'api' ? 'QA-123 cambio de interfaz' : 'base')
      git('remote', 'add', 'origin', 'https://git.example/producto/' + name)
      git('update-ref', 'refs/remotes/origin/qa', 'HEAD')
    }
    const args = ['add', products]
    await configureInventory(root, [...args, '--apply', JSON.parse(await configureInventory(root, args)).confirmation])
    const clones = (await loadInventory(root))!.clones
    const ids = Object.fromEntries(clones.map(c => [basename(c.path), c.id]))
    const relation = { from: 'web', to: 'api', source: 'cliente.ts' }
    const map = { components: ['web', 'api'].map(id => ({ id, role: 'servicio', identity: 'git.example/producto/' + id, sources: ['cliente.ts'] })),
      relations: [relation], order: ['refs/remotes/origin/qa'] }
    const confirmation = JSON.parse(await mapCommand(root, ['--stdin'], map)).confirmation
    await mapCommand(root, ['--stdin', '--apply', confirmation], map)
    const { key } = await saveSnapshot(root, ['local', 'QA-123.md'], {
      origin: 'QA-123.md', id: 'QA-123', criteria: ['Mostrar el total'], criterionIds: ['C-1']
    }, 'Pedido')
    const audit = JSON.parse(await auditCommand([key], root))
    expect(audit.scope).toEqual(expect.arrayContaining([expect.objectContaining({ repo: ids.web, association: 'dependencia confirmada' })]))
    const run = (id: string) => delegation(['functional-audit', 'QA-123', '--repo', id], root)
    const raw = await run(ids.web)
    expect(Buffer.byteLength(raw)).toBeLessThan(4000)
    const packet = JSON.parse(raw)
    expect(packet).toMatchObject({ criteria: ['Mostrar el total'], criterionIds: ['C-1'], progress: { open: [] },
      repo: { id: ids.web, ref: 'refs/remotes/origin/qa', changes: [], reason: 'relacionado con api', relations: [relation] } })
    expect(raw).not.toContain(ids.api)
    expect(JSON.parse(await run(ids.api)).repo).toMatchObject({ changes: [expect.any(String)], sha: expect.any(String), relations: [relation] })
    await expect(run(ids.otro)).rejects.toThrow('fuera del alcance')
    const dir = '.nexo/stories/' + key + '/'
    await progress(root, dir, audit.revision, { revision: audit.revision, id: 'P-1', kind: 'pregunta',
      state: 'abierta', detail: '🌱'.repeat(390), source: 'QA', next: '🌱'.repeat(390) })
    const large = JSON.parse(await run(ids.web))
    expect(large).toMatchObject({ truncated: true, repo: { id: ids.web, relations: [relation] },
      omitted: expect.arrayContaining([{ field: 'progress', source: dir + 'progreso.json' }]) })
    for (const data of [large, JSON.parse(await delegation(['functional-audit', key], root))]) {
      expect(Buffer.byteLength(JSON.stringify(data) + '\n')).toBeLessThanOrEqual(4000)
      expect(data.restrictions).toContain('40 líneas')
    }
  } finally { await rm(root, { recursive: true, force: true }) }
}, 60000)
