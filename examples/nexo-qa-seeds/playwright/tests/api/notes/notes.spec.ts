import { test, expect } from '../../fixture/test.js'
/**
 * Create a note with an attempt-specific key.
 * The new note keeps the supplied label.
 */
test('Create a note', async ({ notes, owner }) => {
  const res = await test.step('[NOTES][POST] Create note', () => notes.create('Primer borrador'))
  expect(res.status()).toBe(201)
  const note = await res.json()
  expect(note).toHaveProperty('id', owner)
  expect(note).toHaveProperty('label', 'Primer borrador')
})
/**
 * Rename an existing note.
 * The new label belongs to the same note.
 */
test('Rename a note', async ({ notes, owner }) => {
  const setup = await notes.create('Borrador')
  expect(setup.status()).toBe(201)
  const res = await test.step('[NOTES][PATCH] Rename note', () => notes.rename('Final'))
  expect(res.status()).toBe(200)
  const note = await res.json()
  expect(note).toHaveProperty('id', owner)
  expect(note).toHaveProperty('label', 'Final')
})

/**
 * Rename a note that has never been created.
 * Missing notes are reported as not found.
 */
test('Reject a missing note', async ({ notes }) => {
  const res = await test.step('[NOTES][PATCH] Rename missing note', () => notes.rename('Final'))
  expect(res.status()).toBe(404)
})
