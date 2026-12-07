import { test, expect } from '../fixture/test.js'
import { Notes } from '../../src/apis/notes/notes.js'
import { CleanupRegistry } from '../../src/test-run/cleanup-registry.js'
import type pg from 'pg'
import { PgClient, sqlFile } from '../../src/db/pg-client.js'
import { deleteOwnedRow } from '../../src/db/postgres-cleaner.js'
/**
 * Read a note through its Request Object with a local pool double.
 * Persistence queries bind the attempt's identifier and owner separately.
 */
test('Read the owned persistence row', async ({ client, owner }) => {
  const pool = {
    query: async (sql: string, values: string[]) => {
      expect(sql).toContain('qa_example.notes')
      expect(values).toEqual([owner, owner])
      return { rows: [{ id: owner, label: 'Borrador' }] }
    },
  }
  const db = new PgClient(pool as unknown as pg.Pool)
  await expect(db.query('notes/delete-note.sql', [owner, owner])).rejects.toThrow('select')
  const notes = new Notes(client, owner, new CleanupRegistry(), { db, cleanup: 'api' })
  expect(await notes.persisted()).toHaveProperty('label', 'Borrador')
  await expect(sqlFile('../select-note.sql')).rejects.toThrow('Ruta')
  await expect(PgClient.open({})).rejects.toThrow('QA_DB_HOST')
})
/**
 * Compensate one owned row in a transaction.
 * An unexpected row count rolls back and unauthorized requests never connect.
 */
test('Guard the deletion and roll back mismatched counts', async ({ owner }) => {
  const calls: string[] = []
  let count = 2
  const pool = {
    connect: async () => ({
      query: async (sql: string, values?: string[]) => {
        calls.push(sql.split(' ')[0])
        if (values) expect(values).toEqual([owner, owner])
        return { rowCount: count }
      },
      release: () => calls.push('release'),
    }),
  } as unknown as pg.Pool
  const db = new PgClient(pool, { QA_ENV: 'test', QA_DB_WRITE_ENV: 'test' })
  const file = 'notes/delete-note.sql'
  for (const settings of [{}, { QA_ENV: 'production', QA_DB_WRITE_ENV: 'production' }])
    await expect(deleteOwnedRow(new PgClient(pool, settings), owner, owner, file)).rejects.toThrow(
      'autorización',
    )
  await expect(deleteOwnedRow(db, owner, 'other', file)).rejects.toThrow('pertenece')
  expect(calls).toHaveLength(0)
  await expect(deleteOwnedRow(db, owner, owner, file)).rejects.toThrow('una fila')
  count = 1
  await deleteOwnedRow(db, owner, owner, file)
  expect(calls).toEqual([
    'BEGIN',
    'DELETE',
    'ROLLBACK',
    'release',
    'BEGIN',
    'DELETE',
    'COMMIT',
    'release',
  ])
})
