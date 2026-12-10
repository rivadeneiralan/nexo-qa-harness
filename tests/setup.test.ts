vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))
import { expect, test, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parse } from 'yaml'
import * as prompts from '@clack/prompts'
import { planNative } from '../src/native'
import { applyPlan, type Files } from '../src/install'
import { manifest, manifestName, configName } from '../src/project'
import { setup } from '../src/setup'
import { inspectResources } from '../src/update'
import { contextStatus } from '../src/context'

vi.mock('@clack/prompts', { spy: true })
test.each(['adopt', 'seed', 'libre'])('setup %s preserva la skill homónima y permite cancelar el cambio de host', async mode => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-setup-'))
  try {
    const own = '.agents/skills/test-design/SKILL.md'
    await mkdir(join(root, '.agents/skills/test-design'), { recursive: true })
    await writeFile(join(root, own), 'Equipo')
    const files: Files = new Map(), originals: Files = new Map()
    const hashes = {}
    const config = { mode, assistants: ['codex'] as ['codex'] }
    await planNative(root, config.assistants, mode, files, originals, hashes)
    files.set(manifestName, manifest(hashes))
    files.set(configName, JSON.stringify(config))
    await applyPlan(root, files, originals)
    expect((await inspectResources(root, config)).conflicts).toEqual([])
    expect(await readFile(join(root, '.agents/skills/nexo-test-design/SKILL.md'), 'utf8')).toContain('name: nexo-test-design')
    expect(await contextStatus(root)).toContain('pendiente')
    for (const save of [false, true]) {
      vi.mocked(prompts.multiselect).mockResolvedValueOnce(['hosts']).mockResolvedValueOnce(['claude'])
      vi.mocked(prompts.confirm).mockResolvedValueOnce(save)
      if (save) expect(await setup(root)).toBe('Cambios guardados.\nAbrí Claude Code en ' + (mode === 'libre' ? 'la carpeta «' + root + '»' : 'este repositorio') + ' y pedile «auditá QA-123».')
      else {
        await expect(setup(root)).rejects.toThrow('cancelada')
        expect(await readFile(join(root, configName), 'utf8')).toBe(JSON.stringify(config))
      }
    }
    vi.mocked(prompts.multiselect).mockResolvedValueOnce(['delegation'])
    vi.mocked(prompts.select).mockResolvedValueOnce('off')
    vi.mocked(prompts.confirm).mockResolvedValueOnce(true)
    await setup(root)
    expect(prompts.select).toHaveBeenCalledWith(expect.objectContaining({
      options: [{ value: 'auto', label: 'Usar subagentes cuando la actividad lo indique' }, { value: 'off', label: 'Trabajar en la sesión principal' }]
    }))
    expect(await readFile(join(root, configName), 'utf8')).toContain('off')
    expect(await readFile(join(root, '.nexo/hosts/claude.md'), 'utf8')).not.toContain('## Delegación automática')
    const agent = await readFile(join(root, '.claude/agents/nexo-finding-review.md'), 'utf8')
    expect(parse(agent.split('---')[1]).description).not.toContain('Considerá delegar')
    expect(await readFile(join(root, 'CLAUDE.md'), 'utf8')).toContain('.nexo/hosts/claude.md')
    expect(await readFile(join(root, own), 'utf8')).toBe('Equipo')
    await expect(readFile(join(root, '.agents/skills/nexo-test-design/SKILL.md'))).rejects.toThrow()
  } finally { await rm(root, { recursive: true, force: true }) }
})
