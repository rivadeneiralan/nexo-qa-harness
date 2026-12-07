import { request, type APIRequestContext } from '@playwright/test'
import { CleanupRegistry } from '../test-run/cleanup-registry.js'
import { performance } from 'node:perf_hooks'
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
type Options = Pick<
  NonNullable<Parameters<APIRequestContext['fetch']>[1]>,
  'params' | 'data' | 'headers' | 'timeout'
>
export const operations = [
  'catalog.search',
  'summary.search',
  'note.create',
  'note.rename',
  'note.remove',
] as const
export type Operation = (typeof operations)[number]
export interface Evidence {
  method: Method
  operation: Operation
  status: number
  durationMs: number
}
export class HttpClient {
  constructor(
    private readonly context: APIRequestContext,
    private readonly record?: (event: Evidence) => void,
  ) {}
  async send(method: Method, path: string, operation: Operation, options: Options = {}) {
    if (!path.startsWith('/') || path.startsWith('//') || /[\\\s]/.test(path))
      throw new Error('Se requiere una ruta relativa al servicio')
    const start = performance.now()
    const response = await this.context.fetch(path, { ...options, method, maxRedirects: 0 })
    this.record?.({
      method,
      operation,
      status: response.status(),
      durationMs: Math.round(performance.now() - start),
    })
    return response
  }
}
export async function withClient<T>(
  baseURL: string,
  use: (client: HttpClient) => Promise<T>,
  token?: string,
  record?: (event: Evidence) => void,
  factory: Pick<typeof request, 'newContext'> = request,
) {
  const context = await factory.newContext({
    baseURL,
    ignoreHTTPSErrors: false,
    timeout: 10000,
    extraHTTPHeaders: token ? { Authorization: 'Bearer ' + token } : {},
  })
  const cleanup = new CleanupRegistry()
  cleanup.add(() => context.dispose())
  return cleanup.run(() => use(new HttpClient(context, record)))
}
