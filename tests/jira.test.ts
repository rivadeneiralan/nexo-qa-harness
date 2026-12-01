import { expect, test, vi } from 'vitest'
import { spawnSync } from 'node:child_process'
import { boardOrigin, readJira } from '../src/jira'
vi.mock('node:child_process', { spy: true })
const instance = 'https://qa.example'
const status = 'Authenticated\nSite: qa.example\nEmail: qa@example.test\nAuthentication Type: oauth'
const issue = JSON.stringify({ key: 'QA-1', fields: { summary: 'Entrega' } })
test.each(['acli', 'mcp-acli'] as const)('lee por clave con %s', method => {
  const run = vi.fn().mockReturnValueOnce(status).mockReturnValueOnce(issue)
  expect(readJira({ instance, method }, 'QA-1', method === 'acli' ? undefined : 'mcp-unavailable', run).url).toBe(instance + '/browse/QA-1')
  expect(run.mock.calls[1][0]).toEqual(['jira', 'workitem', 'view', 'QA-1', '--fields', '*all', '--json'])
})
test.each(['denied', '404', undefined])('no activa fallback con %s', reason => {
  const run = vi.fn()
  expect(() => readJira({ instance, method: 'mcp-acli' }, 'QA-1', reason, run)).toThrow()
  expect(run).not.toHaveBeenCalled()
})
test.each(['', status.replace('qa.example', 'other.example'), status.replace('oauth', 'api_token')])('detiene la lectura si no verifica la sesión', auth => {
  const run = vi.fn().mockReturnValue(auth)
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, run)).toThrow()
  expect(run).toHaveBeenCalledTimes(1)
})
test.each(['invalid', '{}'])('rechaza respuestas inválidas', output => {
  expect(() => readJira({ instance, method: 'acli' }, 'QA-1', undefined, vi.fn().mockReturnValueOnce(status).mockReturnValueOnce(output))).toThrow()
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
