import pg, { type PoolClient, type QueryResultRow } from 'pg'
import { readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, relative, isAbsolute, sep } from 'node:path'
import { authorizeWrite, type Settings } from '../config/environment.js'
const directory = fileURLToPath(new URL('./sql/', import.meta.url))
export async function sqlFile(name: string) {
  if (!/^[a-z][a-z0-9-]*\/(?:select|delete|update)-[a-z0-9-]+\.sql$/.test(name))
    throw new Error('Ruta SQL inválida')
  const path = await realpath(resolve(directory, name))
  const part = relative(await realpath(directory), path)
  if (part === '..' || part.startsWith('..' + sep) || isAbsolute(part))
    throw new Error('Ruta SQL fuera del directorio')
  return readFile(path, 'utf8')
}
export class PgClient {
  private readonly writeSettings: Settings
  constructor(
    private pool: Pick<pg.Pool, 'query' | 'end' | 'connect'>,
    settings: Settings = {},
  ) {
    this.writeSettings = { QA_ENV: settings.QA_ENV, QA_DB_WRITE_ENV: settings.QA_DB_WRITE_ENV }
  }
  static async open(settings: Settings = process.env) {
    function required(key: string) {
      const value = settings['QA_DB_' + key]
      if (!value) throw new Error('CONFIGURACION: falta QA_DB_' + key)
      return value
    }
    const ca = settings.QA_DB_CA_FILE ? await readFile(settings.QA_DB_CA_FILE, 'utf8') : undefined
    const port = Number(settings.QA_DB_PORT || 5432)
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error('Puerto PostgreSQL inválido')
    return new PgClient(
      new pg.Pool({
        host: required('HOST'),
        database: required('NAME'),
        user: required('USER'),
        password: required('PASSWORD'),
        port,
        max: 2,
        connectionTimeoutMillis: 5000,
        statement_timeout: 10000,
        ssl: { rejectUnauthorized: true, ca },
      }),
      settings,
    )
  }
  async query<T extends QueryResultRow>(file: string, values: unknown[]) {
    if (!file.split('/')[1]?.startsWith('select-'))
      throw new Error('Se requiere una consulta select versionada')
    return this.pool.query<T>(await sqlFile(file), values)
  }
  requireWriteAccess() {
    authorizeWrite('DB', this.writeSettings)
  }
  async writeTransaction<T>(work: (client: PoolClient) => Promise<T>) {
    this.requireWriteAccess()
    const client = await this.pool.connect()
    let discard = false
    try {
      await client.query('BEGIN')
      const result = await work(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch (rollback) {
        discard = true
        throw new AggregateError([error, rollback], 'Falló el rollback', { cause: error })
      }
      throw error
    } finally {
      client.release(discard)
    }
  }
  close() {
    return this.pool.end()
  }
}
