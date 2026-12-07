import { test, expect } from '../fixture/test.js'
import { contracts, operations } from '../../src/openapi/document.js'
/**
 * Read the published catalog operations.
 * The search operation declares its success status.
 */
test('Inventory the catalog contract', async () => {
  const entries = await test.step('[OPENAPI][GET] Read local inventory', async () =>
    operations(await contracts.load()))
  expect(entries.find((op) => op.method === 'GET' && op.path === '/products')?.statuses).toContain(
    '200',
  )
})
