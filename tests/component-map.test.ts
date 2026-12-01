import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { configureInventory, loadInventory } from '../src/repo-inventory'
import { mapCommand, readMap, validationOrder, sourceReview } from '../src/component-map'

test('transporta roles, relaciones y etapas sin rutas ni credenciales; exige elegir entre dos copias', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-mapa-'))
  try {
    const hosts = ['primera', 'segunda'].map(n => join(temp, n))
    for (const [i, root] of hosts.entries()) {
      const products = join(root, 'producto')
      await mkdir(products, { recursive: true })
      for (const name of ['web', 'bff', 'api']) {
        const path = join(products, name)
        execFileSync('git', ['init', '-q', path])
        const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd: path })
        git('commit', '--allow-empty', '-qm', 'base')
        const alias = i ? 'central' : 'origin'
        git('remote', 'add', alias, i ? 'git@git.example:equipo/' + name + '.git' : 'https://qa:clave-fixture@git.example/equipo/' + name + '.git')
        for (const stage of ['uno', 'dos']) git('update-ref', 'refs/remotes/' + alias + '/' + stage, 'HEAD')
      }
      if (i) await cp(join(products, 'api'), join(products, 'segunda-api'), { recursive: true })
      const args = ['add', products]
      await configureInventory(root, [...args, '--apply', JSON.parse(await configureInventory(root, args)).confirmation])
    }
    const [a, b] = hosts
    const proposal = {
      components: ['web', 'bff', 'api'].map((id, i) => ({ id, role: ['frontend', 'bff', 'backend'][i], identity: 'git.example/equipo/' + id, sources: ['src/cliente.ts'] })),
      order: ['refs/remotes/origin/uno', 'refs/remotes/origin/dos'], relations: [{ from: 'web', to: 'bff', source: 'src/cliente.ts' }, { from: 'bff', to: 'api', source: 'src/api.ts' }], share: true
    }
    const plan = JSON.parse(await mapCommand(a, ['--stdin'], proposal))
    expect(plan.status).toBe('propuesta')
    expect((await readMap(a)).map.components).toEqual([])
    await mapCommand(a, ['--stdin', '--apply', plan.confirmation], proposal)
    const file = '.nexo/context/components.json', raw = await readFile(join(a, file), 'utf8')
    for (const value of [temp, 'clave-fixture', 'https://', 'git@']) expect(raw).not.toContain(value)
    await mkdir(join(b, '.nexo/context'), { recursive: true }); await cp(join(a, file), join(b, file))
    const result = JSON.parse(await mapCommand(b, []))
    expect(result.associations.filter((a: { repo?: string }) => a.repo)).toHaveLength(2)
    const api = result.associations.find((a: { component: string }) => a.component === 'api')
    expect(api.candidates).toHaveLength(2)
    const bind = { bindings: { api: api.candidates[1] } }
    const confirm = JSON.parse(await mapCommand(b, ['--stdin'], bind)).confirmation
    await mapCommand(b, ['--stdin', '--apply', confirm], bind)
    const map = (await readMap(b)).map
    const clone = (await loadInventory(b))!.clones.find(c => c.id === bind.bindings.api)!
    expect(validationOrder(clone, map, map.components.find(c => c.id === 'api'))).toEqual(['refs/remotes/central/uno', 'refs/remotes/central/dos'])
    const web = (await loadInventory(a))!.clones.find(c => c.path.endsWith('web'))!
    const firstMap = (await readMap(a)).map
    await mkdir(join(web.path, 'src'))
    await writeFile(join(web.path, 'src/cliente.ts'), 'cliente actualizado')
    const review = await sourceReview(a, web, firstMap, firstMap.components.find(c => c.id === 'web')!)
    expect(review.changed).toEqual(['src/cliente.ts'])
    expect(review.relations).toEqual([{ from: 'web', to: 'bff', source: 'src/cliente.ts' }])
    await expect(mapCommand(a, ['--stdin'], { relations: [{ from: 'web', to: 'api', source: 'C:/Users/Alan/.env' }] })).rejects.toThrow()
    expect(await readFile(join(b, file), 'utf8')).toBe(raw)
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 40000)
