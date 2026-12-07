import { test, expect } from '../fixture/test.js'
/**
 * Search from the catalog page.
 * The list displays the matching product.
 */
test('Filter the visible catalog', async ({ page, origin }) => {
  await page.goto(origin)
  await page.getByRole('textbox', { name: 'Buscar' }).fill('mat')
  await test.step('[FRONT][GET] Search catalog', () =>
    page.getByRole('button', { name: 'Buscar' }).click())
  await expect(page.getByRole('listitem')).toHaveText(['Mate'])
})
