import { test, expect } from '../fixture/test.js'
import type { TestResult, TestCase } from '@playwright/test/reporter'
import { classify, summarize } from '../../src/reporting/summary.js'
import { safeEvidence } from '../../src/reporting/evidence.js'
/**
 * Record an HTTP event containing extra private fields.
 * The serialized attachment includes only known operation metadata.
 */
test('Allowlist API evidence', () => {
  const event = {
    method: 'GET' as const,
    operation: 'catalog.search' as const,
    status: 500,
    durationMs: 1,
    name: 'secret',
    message: 'secret',
    detail: 'secret',
    url: 'https://secret.invalid',
    headers: { secret: true },
  }
  expect(Object.keys(safeEvidence(event))).toEqual(['method', 'operation', 'status', 'durationMs'])
  expect(JSON.stringify(safeEvidence(event))).not.toContain('secret')
})
/**
 * Summarize a retry after an unclassified failure.
 * Attempts stay together and arbitrary error text cannot establish a cause.
 */
test('Keep retry history without sensitive messages', () => {
  const first = {
    retry: 0,
    duration: 19,
    status: 'failed',
    steps: [],
    errors: [{ message: '500 secret' }],
    annotations: [],
  } as unknown as TestResult
  const retry = { ...first, retry: 1, status: 'passed' as const }
  const entry = summarize({
    id: 'secret test',
    results: [first, retry],
    parent: { project: () => ({ name: 'backend' }) },
    outcome: () => 'flaky',
  } as TestCase)
  expect(entry.outcome).toBe('flaky')
  expect(entry.attempts).toHaveLength(2)
  expect(entry.attempts[0].errorCount).toBe(1)
  expect(entry.attempts[0].classification).toContain('INDETERMINADO')
  expect(JSON.stringify(entry)).not.toContain('secret')
  const contractStep: TestResult['steps'][number] = {
    titlePath: () => ['Expect "toMatchContract"'],
    annotations: [],
    attachments: [],
    duration: 1,
    startTime: new Date(0),
    category: 'expect',
    title: 'Expect "toMatchContract"',
    error: {},
    steps: [],
  }
  expect(classify({ ...first, steps: [contractStep] })).toContain('OPENAPI')
  const mixed = classify({
    ...first,
    steps: [{ ...contractStep, title: 'Expect "toBe"' }],
    annotations: [{ type: 'qa-cause', description: 'TEARDOWN' }],
  })
  expect(mixed).toContain('TEARDOWN')
  expect(mixed).toContain('INDETERMINADO')
  for (const description of ['TEST', 'SERVICIO', 'OPENAPI', 'TEARDOWN', 'CONFIGURACION'])
    expect(classify({ ...first, annotations: [{ type: 'qa-cause', description }] })).toContain(
      description,
    )
})
