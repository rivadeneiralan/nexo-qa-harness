import type {
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
  FullResult,
} from '@playwright/test/reporter'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const causes = ['TEST', 'SERVICIO', 'OPENAPI', 'TEARDOWN', 'CONFIGURACION'] as const
const layers = ['backend', 'bff', 'front', 'contract-audit', 'utilities']
export function classify(result: TestResult) {
  if (!['failed', 'timedOut', 'interrupted'].includes(result.status)) return []
  const confirmed = causes.filter((c) =>
    result.annotations?.some((a) => a.type === 'qa-cause' && a.description === c),
  )
  const found = new Set<string>(confirmed)
  function inspect(step: TestStep) {
    if (step.error && step.category === 'expect') {
      if (
        step.title === 'Expect "toMatchContract"' ||
        step.title === 'Expect "not.toMatchContract"'
      )
        found.add('OPENAPI')
      else if (confirmed.every((c) => c === 'TEARDOWN')) found.add('INDETERMINADO')
    }
    step.steps.forEach(inspect)
  }
  result.steps.forEach(inspect)
  return found.size ? [...found] : ['INDETERMINADO']
}
export function summarize(test: TestCase) {
  const project = test.parent.project()?.name ?? ''
  return {
    id: createHash('sha256').update(test.id).digest('hex').slice(0, 20),
    project: layers.includes(project) ? project : 'otro',
    outcome: test.outcome(),
    attempts: test.results.map((r) => ({
      retry: r.retry,
      status: r.status,
      durationMs: r.duration,
      errorCount: r.errors.length,
      classification: classify(r),
    })),
  }
}
export default class Summary implements Reporter {
  private suite?: Suite
  onBegin(_config: unknown, suite: Suite) {
    this.suite = suite
  }
  async onEnd(result: FullResult) {
    const tests = this.suite?.allTests().map(summarize) ?? []
    const totals = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 }
    for (const test of tests) totals[test.outcome]++
    await mkdir('test-results', { recursive: true })
    await writeFile(
      'test-results/qa-summary.json',
      JSON.stringify({ status: result.status, totals, tests }, null, 2),
    )
  }
}
