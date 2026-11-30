import { test, expect } from '@playwright/test'

test('encuentra el producto por nombre', () => {
  const productos = ['Mate', 'Termo', 'Bombilla']
  expect(productos.filter(p => p.toLowerCase().includes('mat'))).toEqual(['Mate'])
})
