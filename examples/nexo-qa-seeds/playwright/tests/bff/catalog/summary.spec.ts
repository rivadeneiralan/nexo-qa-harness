import { test, expect } from '../../fixture/test.js'
/**
 * Request the Spanish catalog summary.
 * Matching products expose the display title and locale.
 */
test('Transform a product for display', async ({ summary }) => {
  const res = await test.step('[BFF][GET] Search titles', () => summary.search('mat'))
  expect(res.status()).toBe(200)
  const envelope = await res.json()
  expect(envelope).toHaveProperty('language', 'es')
  expect(envelope.results.find((item: { key: string }) => item.key === 'p-1')).toHaveProperty(
    'title',
    'Mate',
  )
})
