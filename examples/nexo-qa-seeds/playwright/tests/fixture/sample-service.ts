import { createServer, type IncomingMessage } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
const catalog = [
  { id: 'p-1', label: 'Mate' },
  { id: 'p-2', label: 'Termo' },
]
async function body(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk)
  return JSON.parse(Buffer.concat(chunks).toString())
}
export async function withSample<T>(use: (url: string) => Promise<T>) {
  const notes = new Map<string, string>()
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const items = catalog.filter((p) =>
      p.label.toLowerCase().includes((url.searchParams.get('q') ?? '').toLowerCase()),
    )
    const json = (status: number, value: unknown) =>
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    try {
      if (url.pathname === '/')
        res
          .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          .end(
            '<form><label>Buscar <input name="q"></label><button>Buscar</button></form><ul>' +
              items.map((i) => '<li>' + i.label + '</li>').join('') +
              '</ul>',
          )
      else if (url.pathname === '/products') json(200, items)
      else if (url.pathname === '/summary')
        json(200, {
          language: req.headers['accept-language'],
          results: items.map((p) => ({ key: p.id, title: p.label })),
        })
      else if (url.pathname === '/notes' && req.method === 'POST') {
        const { id, label } = await body(req)
        if (notes.has(id)) json(409, {})
        else {
          notes.set(id, label)
          json(201, { id, label })
        }
      } else if (url.pathname.startsWith('/notes/')) {
        const id = url.pathname.slice('/notes/'.length)
        if (!notes.has(id)) json(404, {})
        else if (req.method === 'DELETE') {
          notes.delete(id)
          res.writeHead(204).end()
        } else if (req.method === 'PATCH') {
          const { label } = await body(req)
          notes.set(id, label)
          json(200, { id, label: notes.get(id) })
        } else json(405, {})
      } else json(404, {})
    } catch {
      json(400, {})
    }
  })
  server.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    return await use('http://127.0.0.1:' + (server.address() as AddressInfo).port)
  } finally {
    server.closeAllConnections()
    await new Promise<void>((ok, fail) => server.close((err) => (err ? fail(err) : ok())))
  }
}
