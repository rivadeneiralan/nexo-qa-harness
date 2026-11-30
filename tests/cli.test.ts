import { expect, test } from 'vitest'
import { CANCEL_SYMBOL } from '@clack/prompts'
import { run, version } from '../src/commands'
import { answer } from '../src/ui'

test('ayuda, versión y errores de uso', async () => {
  expect(await run([])).toContain('configure')
  expect(await run(['--version'])).toBe(version)
  await expect(run(['otro'])).rejects.toThrow('desconocido')
  await expect(run(['init', 'otro'])).rejects.toThrow('inesperados')
})

test('la cancelación interrumpe el flujo', () => {
  expect(() => answer(CANCEL_SYMBOL)).toThrow('cancelada')
  expect(answer(false)).toBe(false)
})
