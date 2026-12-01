import { test, expect } from '../../fixtures/catalogo'

test('resume las coincidencias para el frontend', async ({ request, origin }) => {
  const response = await request.get(new URL('/resumen?q=ter', origin).href)
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual({ total: 1 })
})
