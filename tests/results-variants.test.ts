import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { auditReport } from '../src/report'

test('todo FAIL, denegación y todo PASS conservan las ejecuciones del runner en sus casos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-variantes-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [claude]')
    const { key } = await saveSnapshot(root, ['local', 'precio.md'], { origin: 'precio.md' }, 'Precio')
    const { revision } = await workContext(root, key)
    for (const id of ['api', 'web']) await validation(root, key, 'plan', { revision, id, criterion: 'Precio', expected: '12' })
    const input = { revision, source: 'execution', tool: 'runner local', environment: 'fixture', authorizedTestEnvironment: true }
    await writeFile(join(root, 'cliente.mjs'), "import {readFileSync} from 'node:fs'; if(process.env.QA_ROLE !== 'lectura')process.exit(3);const data=JSON.parse(readFileSync('catalogo.json')); console.log(JSON.stringify(['api','web'].map(id=>({id,observed:String(data[id]),status:data[id]===12?'PASS':'FAIL',evidence:'catalogo.json'}))))")
    const read = () => JSON.parse(execFileSync(process.execPath, ['--env-file=.env', 'cliente.mjs'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
    await writeFile(join(root, '.env'), 'QA_ROLE=denegado')
    expect(read).toThrow()
    await validation(root, key, 'block', { revision, id: 'api', reason: 'El cliente requiere rol de lectura.' })
    const empty = await auditReport(root, key)
    expect(empty).toContain('0 de 2')
    expect(empty).toContain('No hay casos ejecutados.')
    expect(empty).toContain('No se registraron hallazgos.')
    await writeFile(join(root, '.env'), 'QA_ROLE=lectura')
    for (const price of [8, 12, 8]) {
      await writeFile(join(root, 'catalogo.json'), JSON.stringify({ api: price, web: price }))
      await validation(root, key, 'import', { ...input, cases: read() })
      const report = await auditReport(root, key)
      const status = price === 12 ? 'PASS' : 'FAIL'
      expect(report).toContain('| api | ' + status + ' |')
      expect(report).toContain('| web | ' + status + ' |')
      expect(report.includes('borrador')).toBe(price !== 12)
    }
    expect((await validation(root, key)).cases?.[0].attempts).toHaveLength(4)
  } finally { await rm(root, { recursive: true, force: true }) }
})
