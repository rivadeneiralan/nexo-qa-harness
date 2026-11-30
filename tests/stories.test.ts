import { expect, test } from 'vitest'
import { markdownStory, remoteStory, storyFields } from '../src/stories'

test('contrato de los tres orígenes con datos disponibles', () => {
  const description = 'Buscar productos'
  const local = markdownStory('demo.md', '# Buscar\nBuscar productos\n## Criterios de aceptación\n- Encuentra mate')
  const jira = remoteStory('jira', { key: 'QA-1', fields: { summary: 'Buscar', description: {
    type: 'doc', content: [{ type: 'paragraph', content: [{ text: description }] }]
  } } })
  const azure = remoteStory('azure', { id: 2, fields: { 'System.Title': 'Buscar', 'System.Description': description,
    'Microsoft.VSTS.Common.AcceptanceCriteria': 'Encuentra mate' } })
  for (const story of [local, jira, azure]) expect(story).toMatchObject({ title: 'Buscar', description })
  expect(local.criteria).toEqual(azure.criteria)
  expect(jira.criteria).toBeUndefined()
})
test.each(['jira', 'azure'] as const)('%s conserva ausencias y explica errores', origin => {
  expect(remoteStory(origin, { key: 'QA-2', id: 3 }).title).toBeUndefined()
  expect(() => remoteStory(origin, { status: 403 })).toThrow('denegado')
  expect(() => remoteStory(origin, { status: 404 })).toThrow('inexistente')
})

test('Jira identifica criterios con nombre de campo confirmado por la instancia', () => {
  const story = remoteStory('jira', { key: 'QA-8', names: { customfield_42: 'Criterios de aceptación' },
    fields: { customfield_42: 'Devuelve solo Mate' } })
  expect(story.criteria).toEqual(['Devuelve solo Mate'])
})

test('el snapshot conserva ADF y criterios originales sin copiar datos de cuenta ni comentarios', () => {
  const description = { type: 'doc', content: [{ type: 'paragraph', content: [{ text: 'Compra' }] }] }
  const fields = { description, customfield_42: 'Confirmar', assignee: { email: 'qa@example.invalid' }, comment: 'interno' }
  expect(storyFields('jira', { names: { customfield_42: 'Acceptance Criteria' }, fields })).toEqual({
    description, customfield_42: 'Confirmar'
  })
})
