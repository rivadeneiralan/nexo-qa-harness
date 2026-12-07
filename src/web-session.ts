import type { Check } from './checks.js'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { pickFolder } from './folder-picker.js'
import { readFile } from 'node:fs/promises'
import { isRecord } from './json-input.js'
import { answerError, type NoticeStatus, type Question } from './wizard.js'

const assets = {
  '/': ['../resources/wizard/index.html', 'text/html'],
  '/wizard.css': ['../resources/wizard/wizard.css', 'text/css'],
  '/wizard.js': ['../resources/wizard/wizard.js', 'text/javascript'],
  '/checks.js': ['../resources/wizard/checks.js', 'text/javascript'],
  '/logo.jpg': ['../NEXO logo localhost.jpg', 'image/jpeg']
} as const

interface Prompt {
  id: number
  question: Question
  picker?: AbortController
  resolve(value: unknown): void
  reject(reason: Error): void
}

// El cuerpo se limita aun cuando el cliente no declara su tamaño.
async function body(request: IncomingMessage): Promise<unknown> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    size += chunk.length
    if (size > 49152) throw new Error()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export class PageDisconnected extends Error {}

// Mantiene una sola pregunta activa. El ID se consume antes de despertar al instalador.
export async function localSession(command: 'init' | 'setup', timeout = 20000, selectFolder = pickFolder) {
  const token = randomBytes(32).toString('base64url')
  let origin = '', step = 0, lastSeen = Date.now(), closed = false
  let prompt: Prompt | undefined
  let checks: Check[] = []
  let notes: { message: string; status?: NoticeStatus }[] = []
  let final: { message: string; failed: boolean } | undefined
  let connected!: (value: boolean) => void, delivered!: () => void
  const ready = new Promise<boolean>(resolve => { connected = resolve })
  const receipt = new Promise<void>(resolve => { delivered = resolve })

  function send(res: ServerResponse, status: number, value?: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(value === undefined ? undefined : JSON.stringify(value))
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (closed || req.headers.host !== origin.slice(7) || (req.headers.origin !== undefined && req.headers.origin !== origin)) return send(res, 403)
    const path = req.url ?? ''
    if (req.method === 'GET' && Object.hasOwn(assets, path)) {
      const [file, type] = assets[path as keyof typeof assets]
      const content = await readFile(new URL(file, import.meta.url))
      res.writeHead(200, { 'Content-Type': type === 'image/jpeg' ? type : type + '; charset=utf-8' })
      res.end(content)
      return
    }
    if (req.headers.authorization !== 'Bearer ' + token) return send(res, 403)
    if (req.method === 'GET' && path === '/state') {
      lastSeen = Date.now()
      connected(true)
      return send(res, 200, { command, step, question: prompt?.question, notes, checks, final })
    }
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return send(res, 403)
    if (path === '/received' && final) {
      res.once('finish', delivered)
      return send(res, 204)
    }
    if (path !== '/answer' && path !== '/cancel' && path !== '/pick-folder') return send(res, 404)
    const input = await body(req)
    if (!isRecord(input) || !prompt || input.id !== prompt.id) return send(res, 409)
    if (path === '/pick-folder') {
      const active = prompt
      if (active.question.kind !== 'text' || !active.question.browseFolders || active.picker) return send(res, 409)
      if (Object.keys(input).some(key => key !== 'id')) return send(res, 400)
      const picker = new AbortController()
      active.picker = picker
      res.once('close', () => picker.abort())
      try {
        const folder = await selectFolder(picker.signal)
        if (!res.destroyed) send(res, active === prompt ? 200 : 409, { path: folder })
      } catch {
        if (!res.destroyed) send(res, 422, { message: 'No pudimos abrir el selector del sistema. Podés pegar la ruta en el campo.' })
      } finally {
        active.picker = undefined
        lastSeen = Date.now()
      }
      return
    }
    const fields = path === '/answer' ? ['id', 'value'] : ['id']
    if (Object.keys(input).some(key => !fields.includes(key))) return send(res, 400)
    const active = prompt
    if (path === '/answer') {
      const message = answerError(active.question, input.value)
      if (message) return send(res, 422, { message })
    }
    active.picker?.abort()
    prompt = undefined
    lastSeen = Date.now()
    checks = []
    notes = []
    send(res, 204)
    if (path === '/cancel') active.reject(new Error('Operación cancelada.'))
    else active.resolve(input.value)
  }

  const server = createServer({ requestTimeout: 10000, headersTimeout: 10000 }, (req, res) => {
    void handle(req, res).catch(() => { if (!res.headersSent) send(res, 400); else res.destroy() })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve() })
  })
  const address = server.address()
  if (!address || typeof address === 'string') { server.close(); throw new Error('Puerto local no disponible.') }
  origin = 'http://127.0.0.1:' + address.port
  function disconnect() {
    connected(false)
    prompt?.picker?.abort()
    prompt?.reject(new PageDisconnected())
    prompt = undefined
    close()
  }
  function close() {
    if (closed) return
    closed = true
    prompt?.picker?.abort()
    clearInterval(watchdog)
    server.close()
    server.closeAllConnections()
  }
  const watchdog = setInterval(() => {
    if (!final && !prompt?.picker && Date.now() - lastSeen > timeout) disconnect()
  }, Math.min(500, timeout))
  server.on('error', disconnect)
  return {
    url: origin + '/#' + token, ready, close,
    checks(rows: Check[]) { checks = [...checks.filter(c => !rows.some(row => row.id === c.id)), ...rows] },
    note(message: string, status?: NoticeStatus) { notes.push({ message, status }) },
    ask(question: Question) {
      if (closed) return Promise.reject(new PageDisconnected())
      return new Promise<unknown>((resolve, reject) => { prompt = { id: ++step, question, resolve, reject } })
    },
    async finish(message: string, failed = false) {
      if (closed) return
      final = { message, failed }
      let timer: NodeJS.Timeout | undefined
      try { await Promise.race([receipt, new Promise<void>(resolve => { timer = setTimeout(resolve, 2500) })]) }
      finally { clearTimeout(timer); close() }
    }
  }
}
