import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { issueStep } from '../src/issues'
import { checkEnvironment } from '../src/environment'
test('usa el cliente local autorizado y verifica un vínculo sintético solo tras revisar el borrador', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-execution-'))
  const site = 'https://qa.example'
  try {
    await mkdir(join(root, '.nexo/local'), { recursive: true })
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode: 'adopt', assistants: ['codex'], integrations: { jira: { instance: site } } }))
    await writeFile(join(root, '.nexo/local/environments.json'), JSON.stringify([{ name: 'local', scope: 'Consultar catálogo' }, { name: 'turno', scope: 'Lectura', window: '09:00-10:00' }]))
    await expect(checkEnvironment(root, 'turno', new Date('2026-10-14T10:00:00Z'))).rejects.toThrow('ventana')
    await expect(checkEnvironment(root, 'otro')).rejects.toThrow('alcance')
    const { key } = await saveSnapshot(root, ['jira', site, 'QA-123'], { origin: 'jira', id: 'QA-123' }, {})
    const { revision } = await workContext(root, key)
    const id = 'C1', environment = 'local'
    const base = { revision, id, environment, source: 'execution', authorizedTestEnvironment: true }
    await validation(root, key, 'plan', { ...base, criterion: 'Precio', expected: '12' })
    await expect(validation(root, key, 'preflight', { ...base, available: false, scopeConfirmed: true })).rejects.toThrow('disponibilidad')
    await validation(root, key, 'preflight', { ...base, available: true, scopeConfirmed: true })
    await writeFile(join(root, '.env'), 'QA_TOKEN=sintetico-reservado\nQA_CATALOGO=datos.json')
    await writeFile(join(root, 'datos.json'), '{"precio":10}')
    await writeFile(join(root, 'consulta.mjs'), "import { readFileSync } from 'node:fs'; if (!process.env.QA_TOKEN) process.exit(1); console.log(JSON.parse(readFileSync(process.env.QA_CATALOGO)).precio)")
    const observed = execFileSync(process.execPath, ['--env-file=.env', 'consulta.mjs'], { cwd: root, encoding: 'utf8' }).trim()
    expect(observed).toBe('10')
    const preflight = { ...base,available:true,scopeConfirmed:true,requiredVariables:['QA_CATALOGO','NEXO_FIXTURE_ROLE'] }
    await expect(validation(root,key,'preflight',preflight)).rejects.toThrow('Falta configurar NEXO_FIXTURE_ROLE')
    await writeFile(join(root,'.env'),'QA_TOKEN=sintetico-reservado\nQA_CATALOGO=datos.json\nNEXO_FIXTURE_ROLE=lectura')
    expect((await validation(root,key,'preflight',preflight)).id).toBe(id)
    const result = await validation(root, key, 'import', { ...base, tool: 'cliente del proyecto', cases: [{ id, status: 'FAIL', observed, evidence: 'consulta: sintetico-reservado' }] })
    expect(await readFile(join(root, result.path!), 'utf8')).not.toContain('sintetico-reservado')
    const { approval } = await issueStep(root, key, 'draft', { revision, title: 'Precio incorrecto', description: 'El catálogo devuelve 10', steps: 'Consultar C1', expected: '12', observed, impact: 'Cobro inferior', kind: 'defecto observado', type: 'Bug', linkType: 'Relates' })
    for (const [approved, canCreateAndLink] of [[false, true], [true, false]]) expect((await issueStep(root, key, 'release', { approval, approved, canCreateAndLink, duplicatesReviewed: true })).status).toBe('borrador')
    const accepted = { approval, approved: true, canCreateAndLink: true, duplicatesReviewed: true }
    expect((await issueStep(root, key, 'release', accepted)).status).toContain('autorizado')
    await expect(issueStep(root, key, 'release', accepted)).rejects.toThrow('envío')
    const issue = { key: 'QA-124', self: site + '/rest/api/3/issue/124', fields: { summary: 'Precio incorrecto', issuelinks: [] as object[] } }
    await expect(issueStep(root, key, 'verify', { approval, issue })).rejects.toThrow('vínculo')
    issue.fields.issuelinks.push({ type: { name: 'Relates' }, outwardIssue: { key: 'QA-123' } })
    expect(await issueStep(root, key, 'verify', { approval, issue })).toMatchObject({ status: 'vínculo verificado', key: 'QA-124' })
  } finally { await rm(root, { recursive: true, force: true }) }
})
