import { test as base } from '@playwright/test'
import { withSample } from './sample-service.js'
import { withClient, type HttpClient, type Evidence } from '../../src/http/client.js'
import { Catalog } from '../../src/apis/catalog/catalog.js'
import { CatalogSummary } from '../../src/apis/bff/catalog/summary.js'
import { Notes } from '../../src/apis/notes/notes.js'
import { CleanupRegistry } from '../../src/test-run/cleanup-registry.js'
import { testOwner } from '../../src/test-run/ownership.js'
import { tokens } from '../../src/auth/tokens.js'
import { safeEvidence } from '../../src/reporting/evidence.js'
export { expect } from '../assertions/expect.js'
export const test = base.extend<{
  origin: string
  client: HttpClient
  catalog: Catalog
  summary: CatalogSummary
  notes: Notes
  owner: string
  auth: ReturnType<typeof tokens>
}>({
  origin: async ({}, use) => withSample(use),
  owner: async ({}, use) => use(testOwner()),
  auth: async ({}, use) => use(tokens()),
  client: async ({ origin }, use, info) => {
    const events: Evidence[] = []
    try {
      await withClient(origin, use, undefined, (event) => {
        if (events.length < 20) events.push(event)
      })
    } finally {
      if (events.length)
        await info.attach('api-evidence', {
          contentType: 'application/json',
          body: Buffer.from(JSON.stringify(events.map(safeEvidence))),
        })
    }
  },
  catalog: async ({ client }, use) => use(new Catalog(client)),
  summary: async ({ client }, use) => use(new CatalogSummary(client)),
  notes: async ({ client, owner }, use, info) => {
    const registry = new CleanupRegistry()
    try {
      await use(new Notes(client, owner, registry))
    } finally {
      try {
        await registry.drain()
      } catch (error) {
        info.annotations.push({ type: 'qa-cause', description: 'TEARDOWN' })
        throw error
      }
    }
  },
})
