import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { refreshInventory, capabilitiesCommand } from '../src/capabilities'
import { auditDiscovery, confirmContext } from '../src/context'
import { prepareVariables } from '../src/env-preparation'
import { sanitizeLocal } from '../src/environment'

let root: string
const write = (name: string, value: string) => writeFile(join(root, name), value)
const read = (name: string) => readFile(join(root, name), 'utf8')
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
beforeEach(async () => {
  vi.stubEnv('BASE_URL', undefined)
  root = await mkdtemp(join(tmpdir(), 'nexo-bootstrap-'))
  await mkdir(join(root, '.nexo/context'), { recursive: true })
  await write('.nexo/config.yaml', 'mode: libre\nassistants: [codex]')
  await write('.nexo/context/project.md', 'Alcance confirmado por el QA.')
  await write('.nexo/context/testing.md', 'Catálogo local.')
  git('init', '-q')
})
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }) })

test('prepara solo el requisito web de Nexo cuando el proyecto carece de convención', async () => {
  await expect(prepareVariables(root, { configurationNeed: 'web-url' })).rejects.toThrow('BASE_URL en .nexo/local/.env')
  expect(await read('.nexo/local/.env')).toBe('BASE_URL=\n')
  expect(git('check-ignore', '.nexo/local/.env')).toBe('.nexo/local/.env')
  await write('.nexo/local/.env', 'BASE_URL=http://127.0.0.1:3123/\n')
  expect(await prepareVariables(root, { configurationNeed: 'web-url' })).toMatchObject({ file: '.nexo/local/.env', variables: ['BASE_URL'] })
  expect(JSON.stringify(await refreshInventory(root))).not.toContain('3123')
  await expect(read('.env')).rejects.toThrow()
})

test('respeta el cargador PostgreSQL, el índice Git y los secretos en un archivo alternativo', async () => {
  await write('package.json', JSON.stringify({ scripts: { 'test:db': 'node --env-file=.env.qa tests/db.mjs' } }))
  await write('playwright.config.ts', "export default { baseURL: 'https://qa.example.invalid/private', storageState: 'fixture' }")
  await write('.gitignore', '/.env*\n')
  await write('.env', 'PGPASSWORD=otro-entorno\n')
  git('add', '-f', '.env')
  const secret = 'solo-para-la-fixture'
  await write('.env.qa', '# QA\r\nPGPASSWORD=' + secret + '\r\nPGUSER=')
  const requiredVariables = ['PGUSER', 'PGDATABASE', 'PGPASSWORD']
  for (const variable of requiredVariables) vi.stubEnv(variable, undefined)
  for (let attempt = 0; attempt < 2; attempt++)
    await expect(prepareVariables(root, { requiredVariables })).rejects.toThrow('PGUSER, PGDATABASE en .env.qa')
  expect(await read('.env.qa')).toBe('# QA\r\nPGPASSWORD=' + secret + '\r\nPGUSER=\r\nPGDATABASE=\r\n')
  expect(await read('.env')).toBe('PGPASSWORD=otro-entorno\n')
  const { configuration } = (await refreshInventory(root)).result
  expect(configuration.variables).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'PGUSER', state: 'vacía' }), expect.objectContaining({ name: 'PGPASSWORD', state: 'presente' })
  ]))
  expect(configuration.hints).toContainEqual({ source: 'playwright.config.ts', hint: 'URL explícita' })
  for (const name of ['capabilities', 'sources']) {
    const data = await read('.nexo/local/' + name + '.json')
    for (const value of [secret, 'otro-entorno', 'example.invalid/private']) expect(data).not.toContain(value)
  }
  expect(await sanitizeLocal(root, 'Diagnóstico ' + secret)).toBe('Diagnóstico [reservado]')
  git('add', '-f', '.env.qa')
  const before = await read('.env.qa')
  await expect(prepareVariables(root, { requiredVariables: ['PGHOST'] })).rejects.toThrow('excluido de Git')
  expect(await read('.env.qa')).toBe(before)
})

test('un archivo sin exclusión o un cargador desconocido requieren una decisión', async () => {
  await write('package.json', JSON.stringify({ scripts: { test: 'node --env-file=.env case.mjs' } }))
  await expect(prepareVariables(root, { configurationNeed: 'postgres-url' })).rejects.toThrow('archivo compatible excluido')
  await expect(read('.env')).rejects.toThrow()
  await write('package.json', JSON.stringify({ scripts: { test: 'node --env-file=$CLIENT_ENV case.mjs' } }))
  await expect(prepareVariables(root, { configurationNeed: 'postgres-url' })).rejects.toThrow('cómo carga')
  await expect(read('.nexo/local/.env')).rejects.toThrow()
})

test('reutiliza el cargador confirmado únicamente para el ambiente y la fuente vigentes', async () => {
  await mkdir(join(root, 'config'))
  await write('package.json', JSON.stringify({ scripts: { test: 'node --env-file=$CLIENT_ENV case.mjs' } }))
  await write('.gitignore', '/config/.env.qa\n')
  const request = { requiredVariables: ['QA_DB_PASSWORD'], environment: 'qa' }
  await expect(prepareVariables(root, { ...request, envFile: 'config/.env.qa', envFileConfirmed: true })).rejects.toThrow('QA_DB_PASSWORD en config/.env.qa')
  expect(await read('config/.env.qa')).toBe('QA_DB_PASSWORD=\n')
  await write('config/.env.qa', 'QA_DB_PASSWORD=solo-config-fixture\n')
  expect(await prepareVariables(root, request)).toMatchObject({ file: 'config/.env.qa' })
  expect(await sanitizeLocal(root, 'solo-config-fixture')).toBe('[reservado]')
  await expect(prepareVariables(root, { ...request, environment: 'otro' })).rejects.toThrow('cómo carga')
  await write('package.json', JSON.stringify({ scripts: { test: 'node --env-file=$OTHER_ENV case.mjs' } }))
  await expect(prepareVariables(root, request)).rejects.toThrow('cómo carga')
})

test('reutiliza las fuentes y conserva notas ante un cambio, una baja o una capacidad nueva', async () => {
  await mkdir(join(root, 'tests'))
  await write('tests/fixture.json', '{"precio":1}')
  await refreshInventory(root)
  expect((await auditDiscovery(root)).status).toBe('inicial')
  await confirmContext(root)
  const before = await read('.nexo/local/sources.json')
  expect(await auditDiscovery(root)).toMatchObject({ status: 'vigente', changed: [] })
  expect(await read('.nexo/local/sources.json')).toBe(before)
  await write('irrelevante.txt', 'Fuera del relevamiento')
  expect((await auditDiscovery(root)).changed).toEqual([])
  await write('testing.md', 'Convenciones del framework')
  expect((await auditDiscovery(root)).changed).toEqual([{ scope: 'qa', path: 'testing.md' }])
  await confirmContext(root)
  await write('tests/fixture.json', '{"precio":12}')
  expect((await auditDiscovery(root)).changed).toEqual([{ scope: 'qa', path: 'tests/fixture.json' }])
  await confirmContext(root)
  await write('cliente.py', 'import os\nos.getenv("QA_DB_ROLE")')
  await capabilitiesCommand(['track', 'cliente.py'], root)
  expect((await auditDiscovery(root)).changed).toEqual([{ scope: 'qa', path: 'cliente.py' }])
  await confirmContext(root)
  await rm(join(root, 'cliente.py'))
  expect((await auditDiscovery(root)).changed).toEqual([{ scope: 'qa', path: 'cliente.py' }])
  expect(await read('.nexo/context/project.md')).toBe('Alcance confirmado por el QA.')
})
