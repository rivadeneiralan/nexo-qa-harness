import { test as base } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'

export { expect } from '@playwright/test'
export const test = base.extend<{ origin: string }>({
  origin: async ({}, use, info) => {
    const configured = process.env['QA_' + info.project.name.toUpperCase() + '_URL']
    if (configured) return use(configured)
    const server = createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://localhost')
      const items = ['Mate', 'Termo'].filter(name => name.toLowerCase().includes((url.searchParams.get('q') || '').toLowerCase()))
      if (url.pathname === '/') {
        res.setHeader('content-type', 'text/html; charset=utf-8')
        res.end('<form><label>Buscar <input name="q"></label><button>Buscar</button></form><ul>' +
          items.map(item => '<li>' + item + '</li>').join('') + '</ul>')
      } else if (url.pathname === '/productos' || url.pathname === '/resumen') {
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(url.pathname === '/resumen' ? { total: items.length } : items))
      } else { res.writeHead(404).end() }
    })
    server.listen(0, '127.0.0.1')
    try {
      await once(server, 'listening')
      await use('http://127.0.0.1:' + (server.address() as AddressInfo).port)
    } finally {
      server.closeAllConnections()
      await new Promise<void>((done, reject) => server.close(err => err ? reject(err) : done()))
    }
  }
})
