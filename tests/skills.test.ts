import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { nativeFiles } from '../src/native'
import { playwrightResults, resultsCommand } from '../src/results'

test.each([['libre', 7], ['seed', 10], ['adopt', 10]] as const)('catálogo nativo en %s', async (mode, count) => {
  const files = await nativeFiles(['codex'], mode)
  const skills = [...files].filter(([name]) => name.endsWith('/SKILL.md'))
  expect(skills).toHaveLength(count)
  for (const [path, contents] of skills) {
    const [, frontmatter, body] = contents.toString().split(/^---\r?$/m)
    const metadata = parse(frontmatter)
    expect(metadata.name).toBe(path.split('/').at(-2))
    expect(metadata.description.trim()).toBeTruthy()
    expect(body.trim()).toBeTruthy()
  }
  expect(files.get('.agents/skills/functional-audit/SKILL.md')?.toString()).toContain('work context CLAVE functional-audit')
  const validation = files.get('.agents/skills/functional-validation/SKILL.md')?.toString()
  expect(validation).toContain('test-results/')
  expect(validation).toContain('confirmá el esperado con el QA')
  expect(files.has('.agents/skills/test-automation/SKILL.md')).toBe(mode !== 'libre')
})

test('normaliza evidencia del runner y preserva reintentos y errores generales', async () => {
  const report = JSON.parse(await resultsCommand('examples/qa/playwright.json'))
  expect(report.tests[0].attempts[0]).toMatchObject({ status: 'passed', durationMs: 6 })
  const data = playwrightResults({ errors: [{ message: 'teardown' }], suites: [{ suites: [{ specs: [
    { id: '1', title: 'prueba', tests: [{ status: 'flaky', results: [
      { status: 'failed', retry: 0, attachments: [{ path: 'evidence.png' }] }, { status: 'passed', retry: 1 }
    ] }] }
  ] }] }] }, 'fixture')
  expect(data.errors).toEqual(['teardown'])
  expect(data.tests[0].attempts.map(run => run.status)).toEqual(['failed', 'passed'])
  expect(data.tests[0].attempts[0].evidence).toEqual(['evidence.png'])
})
