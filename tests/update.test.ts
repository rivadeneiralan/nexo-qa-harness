vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareEngram: async () => '3.7.2', prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex','claude'] }) }))
import { expect, test, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as prompts from '@clack/prompts'
import { run } from '../src/commands'
import { digest, instruction } from '../src/native'
import { manifestName, version } from '../src/project'

vi.mock('@clack/prompts', { spy: true })

test('update conserva framework, contexto y texto ajeno; conflictos y cancelación son atómicos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-update-'))
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root)
  const path = (name: string) => join(root, name)
  vi.mocked(prompts.select).mockResolvedValue('adopt')
  vi.mocked(prompts.multiselect).mockResolvedValueOnce(['codex', 'claude']).mockResolvedValueOnce([])
  vi.mocked(prompts.text).mockResolvedValue('')
  vi.mocked(prompts.confirm).mockResolvedValue(true)
  try {
    await writeFile(path('pytest.ini'), '[pytest]')
    await run(['init'])
    const skill = '.agents/skills/project-discovery/SKILL.md'
    const original = await readFile(path(skill), 'utf8')
    const oldBlock = '<!-- nexo:qa -->\nanterior\n<!-- /nexo:qa -->\n'
    const userText = 'Instrucciones propias\n'
    await writeFile(path('AGENTS.md'), userText + oldBlock + userText)
    const installed = JSON.parse(await readFile(path(manifestName), 'utf8'))
    const procedure = '.agents/skills/functional-validation/SKILL.md'
    const hosts = ['.nexo/hosts/codex.md', '.nexo/hosts/claude.md']
    for (const host of hosts) expect(await readFile(path(host), 'utf8')).toContain('voseo natural')
    for (const resource of [procedure, ...hosts]) {
      await writeFile(path(resource), 'instrucciones anteriores')
      installed.resources[resource] = digest('instrucciones anteriores')
    }
    installed.version = '0.0.1'
    installed.resources[skill] = digest('anterior')
    installed.resources['AGENTS.md'] = digest(oldBlock)
    await writeFile(path(manifestName), JSON.stringify(installed))
    await writeFile(path(skill), 'edición local')
    await writeFile(path('.nexo/context/project.md'), 'contexto propio')
    expect(await run(['doctor'])).toContain('Conflicto: ' + skill)
    await expect(run(['update'])).rejects.toThrow(skill)
    expect(await readFile(path(skill), 'utf8')).toBe('edición local')
    await writeFile(path(skill), 'anterior')
    vi.mocked(prompts.confirm).mockResolvedValueOnce(false)
    await expect(run(['update'])).rejects.toThrow('cancelada')
    expect(await readFile(path('AGENTS.md'), 'utf8')).toBe(userText + oldBlock + userText)
    await run(['update'])
    expect(await readFile(path('AGENTS.md'), 'utf8')).toBe(userText + instruction + userText)
    expect(await readFile(path(skill), 'utf8')).toBe(original)
    expect(await readFile(path(procedure), 'utf8')).toContain('test-results/')
    for (const host of hosts) {
      const updated = await readFile(path(host), 'utf8')
      expect(updated).toContain('nexo schema COMANDO ACCIÓN')
      expect(updated).toContain('voseo natural')
    }
    expect(JSON.parse(await readFile(path(manifestName), 'utf8')).version).toBe(version)
    expect(await readFile(path('pytest.ini'), 'utf8')).toBe('[pytest]')
    expect(await readFile(path('.nexo/context/project.md'), 'utf8')).toBe('contexto propio')
    expect(await run(['update'])).toContain('al día')
    const diagnosis = await run(['doctor'])
    expect(diagnosis).toContain('Los recursos están al día.')
    expect(diagnosis).not.toContain(skill)
    expect(await run(['doctor', '--verbose'])).toContain(skill + ' vigente')
  } finally {
    cwd.mockRestore()
    await rm(root, { recursive: true, force: true })
  }
})
