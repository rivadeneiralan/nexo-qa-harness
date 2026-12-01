import { expect, test } from 'vitest'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { remoteStory } from '../src/stories'
import { saveSnapshot, workContext } from '../src/work'
import { validation } from '../src/validation'

test('preserva ADF, discrimina fuentes y mantiene casos al actualizar metadatos', async () => {
  const p = (text: string) => ({ type: 'paragraph', content: [{ text }] })
  const fields = {
    description: {
      type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [{ text: 'Criterios de aceptación' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [p('Filtra por zona')] }] }]
    }, status: { name: 'Nuevo' }, parent: { key: 'QA-1' },
    comment: { comments: [{ id: '8', body: p('Ver revisión'), author: { email: 'personal' } }] }
  }
  const from = () => remoteStory('jira', { key: 'QA-123', fields })
  const story = from()
  expect(story.criteria).toEqual(['Filtra por zona'])
  expect(story.description).toContain('## Criterios de aceptación\n- Filtra por zona')
  expect(JSON.stringify(story)).not.toContain('personal')
  const root = await mkdtemp(join(tmpdir(), 'nexo-ingest-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: adopt\nassistants: [claude]')
    const save = () => saveSnapshot(root, ['jira', 'a', 'QA-123'], from(), {})
    await save()
    const { revision } = await workContext(root, 'QA-123')
    await validation(root, 'QA-123', 'plan', { revision, id: 'C1', criterion: 'Zona', expected: 'Local' })
    fields.status.name = 'En curso'
    expect(await save()).not.toHaveProperty('pendiente')
    expect((await validation(root, 'QA-123')).cases).toHaveLength(1)
    fields.comment.comments[0].body = p('Ahora incluye zonas vecinas')
    expect(await save()).toHaveProperty('pendiente')
    expect((await validation(root, 'QA-123')).previous).toBe(1)
    await saveSnapshot(root, ['jira', 'b', 'QA-123'], story, {})
    await expect(workContext(root, 'QA-123')).rejects.toThrow('origen')
  } finally { await rm(root, { recursive: true, force: true }) }
})
