vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { saveSnapshot } from '../src/work'
import { discoverRepos } from '../src/repos'
import { writePrivate } from '../src/private'
import { auditCommand } from '../src/audit'
test('acota la comparación a la historia y conserva los consumidores como impacto potencial', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-audit-'))
  const git = (path: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd: path, encoding: 'utf8' }).trim()
  try {
    const ticket = await saveSnapshot(root, ['jira', 'sitio', 'QA-12'], { origin: 'jira', id: 'QA-12', criteria: ['Mostrar total'] }, 'Mostrar total')
    expect(JSON.parse(await auditCommand([ticket.key], root)).scope).toEqual([])
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode: 'libre', assistants: ['claude'], integrations: { jira: { instance: 'sitio' } } }))
    expect(JSON.parse(await auditCommand(['QA-12'], root)).key).toBe(ticket.key)
    await expect(auditCommand(['QA-13'], root)).rejects.toThrow('conector configurado')
    const products = join(root, 'producto')
    await mkdir(products)
    for (const name of ['api', 'web']) {
      const path = join(products, name)
      await mkdir(path)
      git(path, 'init', '-qb', 'integracion')
      await writeFile(join(path, 'contrato.js'), name === 'api' ? 'export const total = 0' : 'mostrar(respuesta.total)')
      git(path, 'add', '.'); git(path, 'commit', '-qm', 'base')
    }
    const repos = await discoverRepos(products)
    const api = repos.find(r => r.path.endsWith('api'))!
    git(api.path, 'checkout', '-qb', 'feature/QA-12')
    await writeFile(join(api.path, 'contrato.js'), 'export const importe = 0')
    git(api.path, 'commit', '-qam', 'nuevo contrato')
    git(api.path, 'branch', 'otra/QA-12')
    git(api.path, 'branch', 'otra/QA-120')
    await writePrivate(root, 'repos', repos.map(r => ({ ...r, branches: ['integracion'] })))
    const ids = [ticket.key, api.id, 'integracion', 'feature/QA-12']
    const candidates = JSON.parse(await auditCommand([ticket.key], root))
    expect(candidates.changes).toEqual([])
    expect(candidates.scope.find((r: {repo: string}) => r.repo === api.id).candidates).toHaveLength(2)
    const result = JSON.parse(await auditCommand(ids, root))
    expect(result.changes).toHaveLength(1)
    expect(result.changes[0]).toMatchObject({ files: ['contrato.js'], change: git(api.path, 'rev-parse', 'HEAD') })
    expect(result.scope.map((r: {repo: string})=>r.repo)).toEqual([api.id])
    expect(result.coverage.searched).toBe(2)
    expect(git(api.path, 'status', '--porcelain')).toBe('')
    await expect(auditCommand([...ids.slice(0, 3), 'no-existe'], root)).rejects.toThrow('ausente')
    await expect(auditCommand([ticket.key, 'ajeno', 'a', 'b'], root)).rejects.toThrow('seleccionado')
  } finally { await rm(root, { recursive: true, force: true }) }
})
