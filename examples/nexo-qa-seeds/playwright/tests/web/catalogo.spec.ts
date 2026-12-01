import { test, expect } from '../../fixtures/catalogo'

test('muestra únicamente los productos que coinciden', async ({ page, origin }) => {
  await page.goto(origin)
  await page.getByLabel('Buscar').fill('MAT')
  await page.getByRole('button', { name: 'Buscar' }).click()
  await expect(page.getByRole('listitem')).toHaveText(['Mate'])
})
