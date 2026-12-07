import { test, expect } from '../fixture/test.js'
import { ContractLoader, contracts, parseDocument } from '../../src/openapi/document.js'
import { validateContract } from '../../src/openapi/validate.js'
/**
 * Validate a component and inline schema with published rules.
 * Invalid types, missing fields and unsupported targets fail closed.
 */
test('Validate only documented response shapes', async () => {
  const doc = await contracts.load()
  expect({ id: 'p', label: 'ok' }).toMatchContract(doc, { component: 'Product' })
  const errors = validateContract({ id: 42, detail: 'synthetic-secret' }, doc, {
    component: 'Product',
  })
  expect(errors.join(' ')).toContain('label')
  expect(errors.join(' ')).toContain('id')
  expect(errors.join(' ')).not.toContain('synthetic-secret')
  const schema = { oneOf: [{ type: 'string', format: 'date' }, { type: 'null' }] }
  for (const value of [null, '2024-02-29']) expect(value).toMatchContract(doc, { schema })
  expect('2024-02-30').not.toMatchContract(doc, { schema })
  expect('missing').not.toMatchContract(doc, { schema: { enum: ['allowed'] } })
  for (const target of [
    { component: 'Missing' },
    { schema: { $async: true, type: 'number' } },
    { schema: { $ref: '#/components/schemas/Missing' } },
    { schema: { $ref: 'https://external.invalid/schema' } },
    { method: 'GET', path: '/products', status: 201 },
    { method: 'POST', path: '/products', status: 200 },
    { method: 'GET', path: '/missing', status: 200 },
    { method: 'GET', path: '/products', status: 200, mediaType: 'text/plain' },
  ]) {
    expect(() => validateContract([], doc, target)).toThrow('OPENAPI')
  }
  expect(() => parseDocument('openapi: 3.0.0')).toThrow('3.1.0')
})
/**
 * Load a configured HTTPS contract with an injected transport.
 * Cache entries are scoped to the environment and failures can be retried.
 */
test('Bound remote contract loading', async () => {
  const url = new URL('https://contract.invalid/spec')
  let calls = 0
  const loader = new ContractLoader(async (_url, init) => {
    calls++
    expect(init?.redirect).toBe('error')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    return calls === 1
      ? new Response('', { status: 502 })
      : new Response('openapi: 3.1.0\npaths: {}')
  })
  const config = { QA_OPENAPI_URL: url.href }
  await expect(loader.load(url, config)).rejects.toThrow('OPENAPI')
  const doc = await loader.load(url, config)
  expect(await loader.load(url, config)).toBe(doc)
  await loader.load(url, { ...config, QA_ENV: 'test' })
  await expect(loader.load(new URL('https://other.invalid'), config)).rejects.toThrow('OPENAPI')
  await expect(
    loader.load(new URL('http://contract.invalid'), { QA_OPENAPI_URL: 'http://contract.invalid' }),
  ).rejects.toThrow('OPENAPI')
  expect(calls).toBe(3)
})
