import { afterEach, expect, test, vi } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as sessions from '../src/web-session'
import { browserSetup } from '../src/web-setup'
import { terminal } from '../src/wizard'

afterEach(() => vi.restoreAllMocks())

test('si no se puede escuchar, el primer paso queda en la terminal', async () => {
  vi.spyOn(sessions, 'localSession').mockRejectedValueOnce(new Error('Puerto ocupado'))
  const open = vi.fn()
  const ask = vi.spyOn(terminal, 'ask').mockResolvedValueOnce(false)
  const result = await browserSetup('setup', async ui => String(await ui.confirm({ message: '¿Aplicar?', initialValue: false })), open)
  expect(result).toBe('false')
  expect(open).not.toHaveBeenCalled()
  expect(ask).toHaveBeenCalledTimes(1)
})

test('al desconectarse conserva la elección y entrega únicamente la confirmación a la terminal', async () => {
  const original = sessions.localSession
  vi.spyOn(sessions, 'localSession').mockImplementation(command => original(command, 650))
  const ask = vi.spyOn(terminal, 'ask').mockResolvedValueOnce(false)
  const root = await mkdtemp(join(tmpdir(), 'nexo-privado-'))
  const secret = 'secreto-sintetico-de-prueba'
  await writeFile(join(root,'.env'), 'API_TOKEN=' + secret)
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  let opened!: (url: URL) => void
  const addressReady = new Promise<URL>(resolve => { opened = resolve })
  try {
    const configuring = browserSetup('init', async ui => {
      ui.note('Alcance previo ' + secret)
      const mode = await ui.select({ message: 'Modo', options: [{ value: 'libre', label: 'Libre', hint: 'Fuente ' + secret }] })
      const applied = await ui.confirm({ message: '¿Aplicar?', initialValue: false })
      return [mode, applied].join(' ')
    }, address => opened(new URL(address)))
    const url = await addressReady
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin, 'Content-Type': 'application/json' }
    let state
    do {
      state = await fetch(url.origin + '/state', { headers }).then(r => r.json())
      if (!state.question) await new Promise(r => setTimeout(r, 5))
    } while (!state.question)
    expect(JSON.stringify(state)).not.toContain(secret)
    expect(JSON.stringify(state)).toContain('[reservado]')
    const response = await fetch(url.origin + '/answer', { method: 'POST', headers, body: JSON.stringify({ id: state.step, value: state.question.options[0].value }) })
    expect(response.status).toBe(204)
    expect(await configuring).toBe('libre false')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask.mock.calls[0][0].kind).toBe('confirm')
  } finally { await rm(root, { recursive: true, force: true }) }
})
