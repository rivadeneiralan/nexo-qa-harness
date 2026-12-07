import { HttpClient } from '../../http/client.js'
import { assertOwner } from '../../test-run/ownership.js'
import type { PgClient } from '../../db/pg-client.js'
import { deleteOwnedRow } from '../../db/postgres-cleaner.js'
import type { CleanupRegistry } from '../../test-run/cleanup-registry.js'
export class Notes {
  constructor(
    private http: HttpClient,
    private owner: string,
    private cleanup: CleanupRegistry,
    private persistence?: { db: PgClient; cleanup: 'api' | 'database' },
  ) {
    assertOwner(owner)
  }
  async create(label: string) {
    if (this.persistence?.cleanup === 'database') this.persistence.db.requireWriteAccess()
    let conflict = false
    this.cleanup.add(async () => {
      if (conflict) return
      if (this.persistence?.cleanup === 'database')
        return deleteOwnedRow(this.persistence.db, this.owner, this.owner, 'notes/delete-note.sql')
      const res = await this.http.send('DELETE', '/notes/' + this.owner, 'note.remove')
      if (![204, 404].includes(res.status()))
        throw new Error('TEARDOWN: no se pudo quitar la nota QA')
    })
    const created = await this.http.send('POST', '/notes', 'note.create', {
      data: { id: this.owner, label },
    })
    conflict = created.status() === 409
    return created
  }
  rename(label: string) {
    return this.http.send('PATCH', '/notes/' + this.owner, 'note.rename', { data: { label } })
  }
  async persisted() {
    if (!this.persistence)
      throw new Error('CONFIGURACION: falta una fuente de persistencia autorizada')
    return (
      await this.persistence.db.query<{ id: string; label: string }>('notes/select-note.sql', [
        this.owner,
        this.owner,
      ])
    ).rows[0]
  }
}
