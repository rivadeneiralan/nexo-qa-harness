import { test, expect } from '../fixture/test.js'
import { request } from '@playwright/test'
import { CleanupRegistry } from '../../src/test-run/cleanup-registry.js'
import { tokens } from '../../src/auth/tokens.js'
import { serviceUrl } from '../../src/config/environment.js'
import { withClient } from '../../src/http/client.js'
import { testOwner } from '../../src/test-run/ownership.js'
/**
 * Resolve a service and a role in the selected environment.
 * Explicit overrides take precedence and missing credentials fail on demand.
 */
test('Resolve only the selected service and credentials', async () => {
  const settings = {
    QA_ENV: 'test',
    QA_TEST_CATALOG_URL: 'https://scoped.invalid',
    QA_TEST_READER_TOKEN: 'synthetic',
  }
  expect(serviceUrl('catalog', settings)).toBe('https://scoped.invalid/')
  expect(serviceUrl('catalog', { ...settings, QA_CATALOG_URL: 'https://override.invalid' })).toBe(
    'https://override.invalid/',
  )
  expect(() => serviceUrl('other', settings)).toThrow('QA_TEST_OTHER_URL')
  expect(() =>
    serviceUrl('catalog', { ...settings, QA_CATALOG_URL: 'http://unsafe.invalid' }),
  ).toThrow('HTTPS')
  const auth = tokens(settings)
  expect(await auth.valid('reader')).toBe('synthetic')
  expect(auth.absent).toBeUndefined()
  expect(auth.invalid).toBe('invalid-synthetic-token')
  expect(() => auth.expired('reader')).toThrow('EXPIRED_TOKEN')
  expect(await tokens({}, async (role) => 'login-' + role).valid('tester')).toBe('login-tester')
})
/**
 * Acquire HTTP contexts for anonymous and authenticated requests.
 * Each context receives the selected credentials and closes even on failure.
 */
test('Dispose each HTTP context', async ({ origin }) => {
  const disposed: boolean[] = []
  for (const token of [undefined, 'synthetic']) {
    const factory: Pick<typeof request, 'newContext'> = {
      async newContext(options) {
        expect(options?.extraHTTPHeaders?.Authorization).toBe(
          token ? 'Bearer synthetic' : undefined,
        )
        expect(options?.ignoreHTTPSErrors).toBe(false)
        const context = await request.newContext(options)
        const close = context.dispose.bind(context)
        context.dispose = async () => {
          await close()
          disposed.push(true)
        }
        return context
      },
    }
    const operation = withClient(
      origin,
      async (client) => {
        if (token) throw new Error('setup')
        const response = await client.send('GET', '/products', 'catalog.search')
        return response.status()
      },
      token,
      undefined,
      factory,
    )
    if (token) await expect(operation).rejects.toThrow('setup')
    else expect(await operation).toBe(200)
  }
  expect(disposed).toHaveLength(2)
})
/**
 * Fail setup after registering dependent cleanup actions.
 * Both errors survive and the connection closes after compensations.
 */
test('Preserve original and teardown failures', async () => {
  const order: string[] = []
  const cleanup = new CleanupRegistry()
  const original = new Error('setup'),
    teardown = new Error('cleanup')
  const failure = await cleanup
    .run(async () => {
      cleanup.add(async () => {
        order.push('close')
      })
      cleanup.add(async () => {
        order.push('parent')
      })
      cleanup.add(async () => {
        order.push('child')
        throw teardown
      })
      throw original
    })
    .catch((error: AggregateError) => error)
  expect(failure.errors[0]).toBe(original)
  expect(failure.errors[1].errors).toContain(teardown)
  await cleanup.drain()
  expect(order).toEqual(['child', 'parent', 'close'])
  expect(new Set(Array.from({ length: 100 }, () => testOwner())).size).toBe(100)
})
