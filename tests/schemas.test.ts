import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { run } from '../src/commands'
import { schemas } from '../src/schemas'
import { kinds, states, progress } from '../src/progress'
import { conclusions, severity, auditReport } from '../src/report'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'
import { issueStep } from '../src/issues'

test('schema publica los valores de los validadores sin inicializar un proyecto', async () => {
  expect(JSON.parse(await run(['schema']))).toEqual(Object.keys(schemas))
  expect(JSON.parse(await run(['schema', 'audit', 'finding'])).enums).toMatchObject({ conclusion: conclusions, severity })
  expect(schemas['work record'].enums).toEqual({ kind: kinds, state: states })
  await expect(run(['schema', 'validate', 'desconocido'])).rejects.toThrow('nexo schema')
})

test('cada ejemplo se puede registrar en una historia vigente', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-esquemas-'))
  try {
    const site = 'https://qa.example.invalid'
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: adopt\nassistants: [codex]\nintegrations: {jira: {instance: "' + site + '", method: mcp}}')
    const { key } = await saveSnapshot(root, ['jira', site, 'QA-1'], { origin: 'jira', id: 'QA-1', criteria: ['Mostrar total'], criterionIds: ['AC-1'] }, {})
    const { revision } = await workContext(root, key)
    const tested = new Set<string>()
    const example = (action: string) => {
      tested.add(action)
      return { ...schemas[action].example, revision }
    }
    for (const action of ['plan', 'design', 'revise', 'preflight', 'block', 'observe', 'import', 'select', 'link'])
      await validation(root, key, action, example('validate ' + action))
    await progress(root, '.nexo/stories/' + key + '/', revision, example('work record'))
    await auditReport(root, key, example('audit finding'))
    const { approval } = await issueStep(root, key, 'draft', example('issue draft'))
    expect((await issueStep(root, key, 'release', { ...example('issue release'), approval })).status).toBe('borrador')
    expect([...tested].sort()).toEqual(Object.keys(schemas).sort())
  } finally { await rm(root, { recursive: true, force: true }) }
})
