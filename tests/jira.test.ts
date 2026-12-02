vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { expect, test, vi } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boardOrigin, readJira } from '../src/jira'
import { workCommand } from '../src/work'
vi.mock('node:child_process', { spy: true })
const instance = 'https://qa.example'
const status = 'Authenticated\nSite: qa.example\nEmail: qa@example.test\nAuthentication Type: oauth'
const issue = JSON.stringify({ key: 'QA-1', fields: { summary: 'Entrega' } })
test.each(['acli', 'mcp-acli'] as const)('lee por clave con %s', method => {
  const run = vi.fn().mockReturnValueOnce(status).mockReturnValueOnce(issue).mockReturnValueOnce(status)
  expect(readJira({ instance, method }, 'QA-1', method === 'acli' ? undefined : 'mcp-unavailable', run).url).toBe(instance + '/browse/QA-1')
  expect(run.mock.calls[1][0]).toEqual(['jira', 'workitem', 'view', 'QA-1', '--fields', '*all', '--json'])
})
test.each(['denied', '404', undefined])('no activa fallback con %s', reason => {
  const run = vi.fn()
  expect(() => readJira({ instance, method: 'mcp-acli' }, 'QA-1', reason, run)).toThrow()
  expect(run).not.toHaveBeenCalled()
})
test.each(['', status.replace('qa.example', 'other.example'), status.replace('oauth', 'unknown')])('detiene la lectura si no verifica la sesión', auth => {
  const run = vi.fn().mockReturnValue(auth)
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, run)).toThrow()
  expect(run).toHaveBeenCalledTimes(1)
})
test.each(['invalid', '{}', issue.replace('QA-1', 'QA-2')])('rechaza respuestas inválidas', output => {
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, vi.fn().mockReturnValueOnce(status).mockReturnValueOnce(output))).toThrow()
})

test.each([status.replace('qa.example', 'other.example'), status.replace('qa@example.test', 'otra@example.test')])('descarta la historia si cambia la sesión durante la lectura', changed => {
  const run = vi.fn().mockReturnValueOnce(status).mockReturnValueOnce(issue).mockReturnValueOnce(changed)
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, run)).toThrow(/sitio activo|cuenta activa/)
})

test('guarda una historia por ACLI con api_token y self interno sin pedir datos por stdin', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-jira-'))
  const auth = status.replace('oauth', 'api_token')
  const internal = 'https://interno.example/rest/api/3/issue/123'
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({
      mode: 'libre', assistants: ['claude'], integrations: { jira: { instance, method: 'acli' } }
    }))
    for (const stdout of [auth, JSON.stringify({ ...JSON.parse(issue), self: internal }), auth]) {
      vi.mocked(spawnSync).mockReturnValueOnce({ status: 0, stdout } as ReturnType<typeof spawnSync>)
    }
    const saved = JSON.parse(await workCommand(['start', 'jira', 'QA-1', '--acli'], root))
    const snapshot = await readFile(join(root, saved.path), 'utf8')
    expect(JSON.parse(snapshot).story).toMatchObject({ id: 'QA-1', title: 'Entrega', url: instance + '/browse/QA-1' })
    expect(snapshot).not.toContain(internal)
  } finally { await rm(root, { recursive: true, force: true }) }
})
test.each([['ENOENT', '', 'Instalá'], ['ETIMEDOUT', '', 'tiempo'], ['', '403', 'denegado'], ['', '404', 'no visible']])('informa fallos sin imprimir la respuesta', (code, stderr, expected) => {
  vi.mocked(spawnSync).mockReturnValueOnce({ status: 1, error: code ? { code } : undefined, stderr } as unknown as ReturnType<typeof spawnSync>)
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1')).toThrow(expected)
})

test.each([
  'https://qa.example', 'https://qa.example/jira/software/projects/QA/boards/17?view=planning#sprint',
  'https://qa.example/secure/RapidBoard.jspa?rapidView=17'
])('guarda solo el sitio del tablero %s', url => { expect(boardOrigin(url)).toBe(instance) })

test.each(['qa.example', 'http://qa.example', 'https://user:clave@qa.example/board', 'file:///tablero'])('rechaza %s', url => {
  expect(() => boardOrigin(url)).toThrow('HTTPS')
})
