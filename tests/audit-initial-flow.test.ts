import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readProjectJira } from '../src/jira-auth'
import { verifyKnowledge } from '../src/learnings'
import { readInput } from '../src/stories'
import { confirmContext } from '../src/context'
import { startStory } from '../src/work'
import { nativeFiles } from '../src/native'

vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: vi.fn() }))
vi.mock('../src/jira-auth', () => ({ readProjectJira: vi.fn() }))
vi.mock('../src/stories', async importOriginal => ({
  ...await importOriginal<typeof import('../src/stories')>(), readInput: vi.fn()
}))

let root: string
const config = (integrations = {}, mode = 'libre') => writeFile(join(root, '.nexo/config.yaml'),
  JSON.stringify({ mode, assistants: ['codex'], integrations }))
beforeEach(async () => {
  vi.resetAllMocks()
  root = await mkdtemp(join(tmpdir(), 'nexo-initial-audit-'))
  await mkdir(join(root, '.nexo/context'), { recursive: true })
  await writeFile(join(root, '.nexo/context/project.md'), 'Alcance confirmado.')
  await writeFile(join(root, '.nexo/context/testing.md'), 'Convenciones confirmadas.')
})
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

test('comprueba requisitos antes de leer y retoma la misma clave sin duplicar la lectura ACLI', async () => {
  const args = ['jira', 'QA-123']
  await expect(startStory(root, args)).rejects.toThrow('nexo init')
  await config()
  await expect(startStory(root, args)).rejects.toThrow('nexo jira configure')
  expect(readProjectJira).not.toHaveBeenCalled()
  await config({ jira: { instance: 'https://qa.example', method: 'acli' } })
  vi.mocked(verifyKnowledge).mockRejectedValueOnce(new Error('Ejecutá nexo memory enable'))
  await expect(startStory(root, args)).rejects.toThrow('nexo memory enable')
  expect(readProjectJira).not.toHaveBeenCalled()
  vi.mocked(readProjectJira).mockRejectedValueOnce(new Error('Falta una sesión válida. Ejecutá nexo jira login'))
  await expect(startStory(root, args)).rejects.toThrow('nexo jira login')
  await expect(readFile(join(root, '.nexo/local/discovery.json'))).rejects.toThrow()
  vi.mocked(readProjectJira).mockResolvedValue({ key: 'QA-123', url: 'https://qa.example/browse/QA-123', fields: { summary: 'Demo' } })
  const first = await startStory(root, args)
  expect(first.discovery.status).toBe('inicial')
  await confirmContext(root)
  const second = await startStory(root, args)
  expect(second.key).toBe(first.key)
  expect(second.discovery.status).toBe('vigente')
  expect(readProjectJira).toHaveBeenCalledTimes(3)
  expect(readInput).not.toHaveBeenCalled()
  await writeFile(join(root, '.nexo/context/testing.md'), 'Convenciones actualizadas.')
  expect((await startStory(root, args)).discovery).toMatchObject({
    status: 'revisión parcial', changed: expect.arrayContaining([{ scope: 'qa', path: '.nexo/context/testing.md' }])
  })
})

test.each(['seed', 'adopt', 'libre'])('Markdown no necesita una integración remota en %s', async mode => {
  await config({}, mode)
  await expect(startStory(root, ['local', 'QA-123.md'])).rejects.toThrow('Revisá su ruta')
  await writeFile(join(root, 'QA-123.md'), '# Demo')
  expect((await startStory(root, ['local', 'QA-123.md'])).discovery.status).toBe('inicial')
  expect(readProjectJira).not.toHaveBeenCalled()
  expect(readInput).not.toHaveBeenCalled()
})

test.each([
  ['jira', 'QA-123', { jira: { instance: 'https://qa.example', method: 'mcp-acli' } },
    { key: 'QA-123', url: 'https://qa.example/browse/QA-123', fields: { summary: 'Demo' } }],
  ['azure', '123', { azure: { organization: 'team', project: 'qa' } },
    { id: 123, url: 'https://dev.azure.com/team/qa/_apis/wit/workItems/123', fields: { 'System.TeamProject': 'qa', 'System.Title': 'Demo' } }]
] as const)('distingue bloqueos de la integración %s sin cambiar de transporte', async (provider, id, integrations, story) => {
  await config(integrations)
  for (const [status, message] of [[401, 'autenticación'], [403, 'denegado'], [404, 'inexistente'], [503, 'disponibilidad']] as const) {
    vi.mocked(readInput).mockResolvedValueOnce({ status, ...story })
    await expect(startStory(root, [provider, id])).rejects.toThrow(message)
  }
  await expect(readFile(join(root, '.nexo/stories/keys.json'))).rejects.toThrow()
  expect(readProjectJira).not.toHaveBeenCalled()
  vi.mocked(readInput).mockResolvedValueOnce(story)
  expect((await startStory(root, [provider, id])).discovery.status).toBe('inicial')
  expect(readInput).toHaveBeenCalledTimes(5)
})

test('ambos hosts reciben la comprobación inicial antes de la lectura y el discovery posterior', async () => {
  const files = await nativeFiles(['codex', 'claude'], 'libre')
  for (const directory of ['.agents', '.claude']) {
    const audit = files.get(directory + '/skills/functional-audit/SKILL.md')!.toString()
    const discovery = files.get(directory + '/skills/project-discovery/SKILL.md')!.toString()
    expect(audit.indexOf('Antes de obtener la historia')).toBeLessThan(audit.indexOf('Usá el campo discovery'))
    expect(audit).toContain('sin una consulta duplicada')
    expect(discovery).toContain('mem_current_project')
    expect(discovery).toContain('Un 404, una denegación o falta de consentimiento no autorizan otro transporte')
    expect(discovery).toContain('no lo ejecutes rutinariamente')
  }
})
