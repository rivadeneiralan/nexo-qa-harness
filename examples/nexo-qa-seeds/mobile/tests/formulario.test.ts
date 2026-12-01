import assert from 'node:assert/strict'
import { test } from 'node:test'
import { remote } from 'webdriverio'
import { sessionOptions } from '../session.ts'

test('el formulario refleja el texto ingresado', async () => {
  const app = await remote(sessionOptions(process.env))
  try {
    await app.$('~Forms').click()
    await app.$('~text-input').setValue('Mate')
    const result = app.$('~input-text-result')
    await app.waitUntil(async () => await result.getText() === 'Mate')
    assert.equal(await result.getText(), 'Mate')
  } finally {
    await app.deleteSession()
  }
})
