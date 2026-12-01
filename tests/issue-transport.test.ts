import { expect, test, vi } from 'vitest'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { issueStep } from '../src/issues'
import { saveSnapshot, workContext } from '../src/work'
test.each([true, false])('ACLI simulado preserva la clave creada cuando el vínculo se verifica: %s', async linked => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-issue-'))
  const site = 'https://qa.example', story = 'QA-123'
  const title = 'Precio incorrecto'
  const run = vi.fn((args: string[]) => {
    switch (args.slice(1, 4).join(' ')) {
      case 'auth status': return 'Site: qa.example\nEmail: qa@example.invalid\nAuthentication Type: oauth'
      case 'workitem link type': return JSON.stringify([{ outward: 'relates to' }])
      case 'workitem search --jql': return JSON.stringify([{ key: 'QA-99' }])
      case 'workitem create --project': return JSON.stringify({ key: 'QA-124' })
      case 'workitem link create': if (!linked) throw new Error('Acceso denegado'); return ''
      case 'workitem view QA-124': return JSON.stringify({ key: 'QA-124', fields: { summary: title, issuelinks: [{ type: { outward: 'relates to' }, outwardIssue: { key: story } }] } })
      default: throw new Error('Operación inesperada')
    }
  })
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode: 'libre', assistants: ['codex'], integrations: { jira: { method: 'acli', instance: site } } }))
    const { key } = await saveSnapshot(root, ['jira', site, story], { origin: 'jira', id: story }, {})
    const { revision } = await workContext(root, key)
    const { approval } = await issueStep(root, key, 'draft', { revision, title, description: 'Precio de pantalla', steps: 'Leer catálogo', expected: '12', observed: 'Sin ejecutar', impact: 'Posible cobro incorrecto', kind: 'hallazgo de código sin ejecutar', type: 'Bug', linkType: 'relates to' })
    const input = { approved: true, approval, canCreateAndLink: true, duplicatesReviewed: true }
    expect((await issueStep(root, key, 'release', input, run)).pending).toEqual(['QA-99'])
    expect(run.mock.calls.filter(([args]) => args[2] === 'create')).toHaveLength(0)
    const result = await issueStep(root, key, 'release', { ...input, reviewedKeys: ['QA-99'] }, run)
    expect(result).toMatchObject({ key: 'QA-124', target: story, status: linked ? 'vínculo verificado' : 'creado; vínculo pendiente' })
    await expect(issueStep(root, key, 'release', input, run)).rejects.toThrow('envío')
    expect(run.mock.calls.filter(([args]) => args[2] === 'create')).toHaveLength(1)
  } finally { await rm(root, { recursive: true, force: true }) }
})
