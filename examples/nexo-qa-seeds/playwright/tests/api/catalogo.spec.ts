import { test, expect } from '../../fixtures/catalogo'

test('busca un producto sin distinguir mayúsculas', async ({ request, origin }) => {
  const response = await request.get(new URL('/productos?q=MAT', origin).href)
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual(['Mate'])
})
