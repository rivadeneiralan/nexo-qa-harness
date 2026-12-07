import { describe, expect, test, vi } from 'vitest'
import { localSession, PageDisconnected } from '../src/web-session'
import { browserSetup, hasDesktop } from '../src/web-setup'
import type { Question } from '../src/wizard'

describe('configurador local', () => {
  test('requiere un escritorio y una sesión interactiva', () => {
    expect(hasDesktop({}, 'win32', true)).toBe(true)
    expect(hasDesktop({}, 'linux', true)).toBe(false)
    for (const env of [{ CI: '1' }, { SSH_CONNECTION: 'local' }, { CODEX_THREAD_ID: 'test' }, { CLAUDECODE: '1' }])
      expect(hasDesktop(env, 'win32', true)).toBe(false)
    expect(hasDesktop({ DISPLAY: ':0' }, 'linux', false)).toBe(false)
  })

  test('reconecta con la misma pregunta, valida y consume una sola respuesta', async () => {
    const session = await localSession('setup')
    const url = new URL(session.url), origin = url.origin
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: origin, 'Content-Type': 'application/json' }
    const state = () => fetch(origin + '/state', { headers }).then(r => r.json())
    const post = (path: string, input: unknown, extra = {}) => fetch(origin + path, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(input) })
    try {
      const question: Question = { kind: 'confirm', message: '¿Guardar?', initialValue: false }
      const answer = session.ask(question)
      expect(await (await fetch(origin + '/')).text()).toContain('Configuración')
      expect((await fetch(origin + '/state')).status).toBe(403)
      expect(await state()).toEqual(await state())
      expect(await session.ready).toBe(true)
      expect((await post('/answer', { id: 1, value: true }, { Origin: 'http://example.invalid' })).status).toBe(403)
      expect((await post('/answer', { id: 1, value: 'sí' })).status).toBe(422)
      expect((await post('/answer', { id: 1, value: false })).status).toBe(204)
      expect(await answer).toBe(false)
      expect((await post('/answer', { id: 1, value: true })).status).toBe(409)
      const cancelled = expect(session.ask(question)).rejects.toThrow('cancelada')
      await post('/cancel', { id: 2 })
      await cancelled
      const done = session.finish('Fin')
      expect((await state()).final.message).toBe('Fin')
      await post('/received', {})
      await done
      await expect(state()).rejects.toThrow()
    } finally { session.close() }
  })

  test('el selector nativo solo devuelve la ruta y permite cancelar sin responder la pregunta', async () => {
    const folder = String.raw`\\wsl.localhost\Ubuntu\home\alan\mis clones`
    let choose!: (path: string | null) => void
    const pick = vi.fn((_signal: AbortSignal) => new Promise<string | null>(resolve => { choose = resolve }))
    const session = await localSession('init', 20000, pick)
    const url = new URL(session.url)
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin, 'Content-Type': 'application/json' }
    const post = (route: string, body: object, extra = {}) => fetch(url.origin + route, {
      method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body)
    })
    try {
      const answer = session.ask({ kind: 'text', message: 'Carpeta', browseFolders: true, defaultValue: '.' })
      expect((await post('/pick-folder', { id: 1 }, { Authorization: '' })).status).toBe(403)
      expect((await post('/pick-folder', { id: 1, directory: '../' })).status).toBe(400)
      expect((await post('/folders', { id: 1 })).status).toBe(404)
      expect(pick).not.toHaveBeenCalled()
      for (const path of [null, folder]) {
        const result = post('/pick-folder', { id: 1 })
        await vi.waitFor(() => expect(pick).toHaveBeenCalledTimes(path ? 2 : 1))
        expect((await post('/pick-folder', { id: 1 })).status).toBe(409)
        choose(path)
        expect(await (await result).json()).toEqual({ path })
      }
      expect((await post('/answer', { id: 1, value: '  ' })).status).toBe(422)
      expect((await post('/answer', { id: 1, value: folder })).status).toBe(204)
      expect(await answer).toBe(folder)
      const optional = session.ask({ kind: 'text', message: 'Opcional', required: false })
      for (const id of [1, 2]) expect((await post('/pick-folder', { id })).status).toBe(409)
      await post('/answer', { id: 2, value: '' })
      expect(await optional).toBe('')
    } finally { session.close() }
  })

  test('cancelar el wizard cierra un selector nativo pendiente', async () => {
    const pick = vi.fn((signal: AbortSignal) => new Promise<null>(resolve => {
      signal.addEventListener('abort', () => resolve(null), { once: true })
    }))
    const session = await localSession('init', 20000, pick)
    const url = new URL(session.url)
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin, 'Content-Type': 'application/json' }
    const post = (path: string) => fetch(url.origin + path, { method: 'POST', headers, body: JSON.stringify({ id: 1 }) })
    try {
      const stopped = expect(session.ask({ kind: 'text', message: 'Repositorios', browseFolders: true })).rejects.toThrow('cancelada')
      const pending = post('/pick-folder')
      await vi.waitFor(() => expect(pick).toHaveBeenCalledOnce())
      expect((await post('/cancel')).status).toBe(204)
      await stopped
      expect((await pending).status).toBe(409)
      expect(pick.mock.calls[0][0].aborted).toBe(true)
    } finally { session.close() }
  })

  test('libera el puerto si la página deja de responder', async () => {
    const session = await localSession('init', 50)
    const pending = session.ask({ kind: 'text', message: 'Carpeta' })
    await expect(pending).rejects.toBeInstanceOf(PageDisconnected)
    expect(await session.ready).toBe(false)
    await expect(fetch(session.url)).rejects.toThrow()
  })

  test('un fallo al abrir el navegador conserva el flujo de terminal', async () => {
    const flow = vi.fn(async () => 'terminal')
    expect(await browserSetup('init', flow, (_url, failed) => failed())).toBe('terminal')
    expect(flow).toHaveBeenCalledTimes(1)
  })
})
