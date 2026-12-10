vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { expect, test, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { nativeFiles, digest } from '../src/native'
import { inspectResources } from '../src/update'
import { manifest, readProject } from '../src/project'
import { applyPlan } from '../src/install'
import { saveSnapshot } from '../src/work'
import { agentFile, delegation } from '../src/agents'
import { parseCatalog, catalogUrl } from '../src/activities'
function descriptionOf(body: string, host: 'codex' | 'claude'): string {
  return host === 'claude' ? parse(body.split('---')[1]).description : JSON.parse(body.match(/^description = (.+)$/m)![1])
}

test.each(['codex', 'claude'] as const)('describe cuándo delegar en %s', async host => {
  const catalog = await parseCatalog(await readFile(catalogUrl, 'utf8'))
  for (const id of ['functional-audit', 'automation-review']) {
    const activity = catalog.activities.find(a => a.id === id)!
    const { body } = agentFile(host, activity, catalog.profiles[activity.profile], 'procedimiento')
    expect(body).not.toMatch(/(?:40|10) líneas/)
    expect(body).toContain('Impacto fuera de este repo')
    expect(body).toContain('todos los hallazgos')
    const description = descriptionOf(body, host)
    const activation = host === 'codex' ? 'Solicitá este subagente cuando ' : 'Usá este subagente proactivamente cuando '
    expect(description).toBe(activity.name + (activity.delegation ? '. ' + activation + activity.delegation.trigger : ''))
    expect(body).toContain('No controles el navegador')
  }
})

test('genera perfiles independientes y actualiza solo recursos gestionados', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-agent-'))
  const config = { mode: 'adopt', assistants: ['codex', 'claude'] as ('codex' | 'claude')[] }
  try {
    const files = await nativeFiles(config.assistants, config.mode)
    const findingSkill = '.agents/skills/finding-review/SKILL.md'
    const finding = files.get('.claude/agents/nexo-finding-review.md')!.toString()
    expect(parse(finding.split('---')[1]).tools).toEqual(['Read', 'Grep', 'Glob'])
    expect(files.get('.codex/agents/nexo-finding-review.toml')).toContain('solo lectura')
    files.delete(findingSkill) // Instalación anterior a la incorporación de la skill.
    const agent = '.codex/agents/nexo-automation-review.toml'
    const reviewer = files.get('.claude/agents/nexo-automation-review.md')!.toString()
    expect(parse(reviewer.split('---')[1]).tools).toEqual(['Read', 'Grep', 'Glob'])
    const policy = await parseCatalog(await readFile(catalogUrl, 'utf8'))
    const review = policy.activities.find(a => a.id === 'automation-review')!
    expect(policy.activities.find(a => a.id === 'finding-review')).toMatchObject({
      profile: 'detailed', access: 'lectura', modes: ['seed', 'adopt', 'libre']
    })
    const profile = structuredClone(policy.profiles[review.profile])
    profile.codex.model = 'candidate'
    expect(agentFile('codex', review, profile, 'procedimiento').body).toContain('model = "candidate"')
    expect(files.has('.codex/agents/nexo-read-story.toml')).toBe(false)
    const hashes = Object.fromEntries([...files].map(([p, data]) => [p, digest(data)]))
    hashes[agent] = digest('anterior')
    files.set(agent, 'anterior')
    const oldResources = config.assistants.flatMap(host => [
      '.nexo/hosts/' + host + '.md',
      '.' + host + '/agents/nexo-finding-review.' + (host === 'claude' ? 'md' : 'toml'),
      (host === 'codex' ? '.agents' : '.claude') + '/skills/functional-validation/SKILL.md'
    ])
    for (const path of oldResources) {
      files.set(path, 'recurso anterior')
      hashes[path] = digest('recurso anterior')
    }
    files.set('.nexo/managed.json', manifest(hashes))
    files.set('.nexo/config.yaml', JSON.stringify(config))
    await applyPlan(root, files)
    expect((await readProject(root))?.config.delegation).toBe('auto')
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ ...config, delegation: 'siempre' }))
    await expect(readProject(root)).rejects.toThrow('Configuración inválida')
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify(config))
    const story = await saveSnapshot(root, ['local', 'demo.md'], { origin: 'demo.md' }, 'fuente original')
    const packet = JSON.parse(await delegation(['automation-review', story.key], root))
    expect(packet.references).toContain(story.path)
    expect(packet).not.toHaveProperty('history')
    await expect(delegation(['read-story'], root)).rejects.toThrow('herramienta')
    const plan = await inspectResources(root, config)
    expect(plan.conflicts).toEqual([])
    await applyPlan(root, plan.files, plan.originals)
    for (const path of oldResources) {
      expect(plan.files.has(path)).toBe(true)
      expect(await readFile(join(root, path), 'utf8')).not.toBe('recurso anterior')
    }
    expect(await readFile(join(root, findingSkill), 'utf8')).toContain('dudoso')
    expect(JSON.parse(await delegation(['finding-review', story.key], root)).agent).toBe('nexo-finding-review')
    expect(await readFile(join(root, agent), 'utf8')).toContain('model_reasoning_effort')
    expect(await readFile(join(root, story.path), 'utf8')).toContain('fuente original')
    for (const delegation of ['off', 'auto'] as const) {
      await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ ...config, delegation }))
      const update = await inspectResources(root, (await readProject(root))!.config)
      expect(update.conflicts).toEqual([])
      await applyPlan(root, update.files, update.originals)
      for (const host of config.assistants) {
        const path = '.' + host + '/agents/nexo-finding-review.' + (host === 'claude' ? 'md' : 'toml')
        const description = descriptionOf(await readFile(join(root, path), 'utf8'), host)
        const activity = policy.activities.find(a => a.id === 'finding-review')!
        expect(description === activity.name).toBe(delegation === 'off')
      }
      for (const host of config.assistants)
        expect((await readFile(join(root, '.nexo/hosts', host + '.md'), 'utf8')).includes('## Delegación automática')).toBe(delegation === 'auto')
    }
    await writeFile(join(root, agent), 'cambio propio')
    expect((await inspectResources(root, config)).conflicts.join()).toContain(agent)
  } finally { await rm(root, { recursive: true, force: true }) }
})
