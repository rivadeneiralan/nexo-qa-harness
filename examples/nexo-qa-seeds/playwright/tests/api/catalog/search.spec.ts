import { test, expect } from '../../fixture/test.js'
import { contracts } from '../../../src/openapi/document.js'
/**
 * Search the catalog by label.
 * Only matching products appear in the result.
 */
test('Search for a matching product', async ({ catalog }) => {
  const response = await test.step('[CATALOG][GET] Search products', () => catalog.search('mat'))
  expect(response.status()).toBe(200)
  const items: unknown = await response.json()
  expect(items).toMatchContract(await contracts.load(), {
    method: 'GET',
    path: '/products',
    status: 200,
  })
  if (!Array.isArray(items)) throw new Error('Se esperaba una colección')
  expect(items.find((p: { id: string }) => p.id === 'p-1')).toHaveProperty('label', 'Mate')
  expect(items.every((p: { label: string }) => p.label.toLowerCase().includes('mat'))).toBe(true)
})
