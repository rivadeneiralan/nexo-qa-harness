import { assertOwner } from '../test-run/ownership.js'
import { PgClient, sqlFile } from './pg-client.js'
export async function deleteOwnedRow(db: PgClient, owner: string, id: string, file: string) {
  if (!file.split('/')[1]?.startsWith('delete-'))
    throw new Error('Se requiere una compensación delete versionada')
  assertOwner(owner)
  if (id !== owner) throw new Error('El recurso no pertenece al intento')
  const sql = await sqlFile(file)
  await db.writeTransaction(async (client) => {
    const result = await client.query(sql, [id, owner])
    if (result.rowCount !== 1) throw new Error('TEARDOWN: se esperaba exactamente una fila propia')
  })
}
