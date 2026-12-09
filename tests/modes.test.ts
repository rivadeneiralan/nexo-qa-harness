vi.mock('../src/memory', async importOriginal => ({ ...await importOriginal<typeof import('../src/memory')>(), prepareWizard: async () => ({ version: '3.7.2', availableHosts: ['codex', 'claude'] }) }))
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import * as prompts from '@clack/prompts'
import { parse } from 'yaml'
import { init } from '../src/init'

vi.mock('@clack/prompts', { spy: true })
let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nexo-mode-'))
  vi.stubEnv(process.platform === 'win32' ? 'APPDATA' : 'XDG_CONFIG_HOME', root)
  vi.mocked(prompts.multiselect).mockResolvedValue(['claude'])
  vi.mocked(prompts.text).mockResolvedValue('')
  vi.mocked(prompts.confirm).mockResolvedValue(true)
})
afterEach(async () => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

test.each(['pytest', 'playwright'])('Adopt reconoce %s y preserva sus archivos', async id => {
  const source = join('examples/nexo-qa-seeds', id)
  await cp(source, root, { recursive: true })
  vi.mocked(prompts.select).mockResolvedValue('adopt')
  await init(root)
  const config = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
  expect(config.discovery.framework.toLowerCase()).toBe(id)
  for (const name of await readdir(source, { recursive: true, withFileTypes: true })) {
    if (name.isFile()) {
      const original = join(name.parentPath, name.name)
      const copy = join(root, relative(source, original))
      if (relative(source, original) === '.prettierignore') {
        const ownRules = await readFile(original, 'utf8')
        const ignore = await readFile(copy, 'utf8')
        expect(ignore.startsWith(ownRules)).toBe(true)
        expect(ignore.slice(ownRules.length)).toMatch(/^\r?\n?# nexo:qa\r?\n(?:\/[^\r\n]+\r?\n)+# \/nexo:qa\r?\n$/)
      } else expect(await readFile(copy)).toEqual(await readFile(original))
    }
  }
})

test('ambos asistentes reciben la misma skill y preservan sus instrucciones', async () => {
  for (const name of ['CLAUDE.md', 'AGENTS.md']) await writeFile(join(root, name), 'Regla del equipo')
  vi.mocked(prompts.select).mockImplementation(async q => q.options.some(o => o.value === 'libre') ? 'libre' : 'current')
  vi.mocked(prompts.multiselect).mockResolvedValue(['codex', 'claude'])
  await init(root)
  await init(root)
  for (const name of ['CLAUDE.md', 'AGENTS.md']) {
    const body = await readFile(join(root, name), 'utf8')
    expect(body.startsWith('Regla del equipo')).toBe(true)
    expect(body.match(/<!-- nexo:qa -->/g)).toHaveLength(1)
  }
  const skill = 'skills/project-discovery/SKILL.md'
  for (const dir of ['.agents', '.claude'])
    expect(await readFile(join(root, dir, skill))).toEqual(await readFile(skill))
})

test('Libre, reinstalación y paso a Adopt conservan contexto', async () => {
  vi.mocked(prompts.select).mockResolvedValueOnce('libre').mockResolvedValueOnce('current').mockResolvedValueOnce('libre').mockResolvedValueOnce('adopt')
  await init(root)
  expect((await readdir(root)).sort()).toEqual(['.claude', '.engram', '.mcp.json', '.nexo', 'CLAUDE.md'])
  const path = join(root, '.nexo/context/testing.md')
  await writeFile(path, 'contexto propio')
  expect(await init(root)).toContain('Ya configuraste este proyecto para trabajar con QA funcional')
  await init(root)
  const config = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
  expect(config.discovery.framework).toBeUndefined()
  expect(vi.mocked(prompts.text).mock.calls.some(([q]) => q.message.includes('framework'))).toBe(false)
  expect(await readFile(path, 'utf8')).toBe('contexto propio')
})
