import { authorizeWrite, type Settings } from '../config/environment.js'
import { assertOwner } from '../test-run/ownership.js'
import { setTimeout as delay } from 'node:timers/promises'
export class AwsScope {
  constructor(
    readonly owner: string,
    private settings: Settings = process.env,
  ) {
    assertOwner(owner)
  }
  write() {
    authorizeWrite('AWS', this.settings)
  }
}
export const bounded = () => ({ abortSignal: AbortSignal.timeout(10000) })
export async function poll<T>(
  limitMs: number,
  read: (signal: AbortSignal) => Promise<T | undefined>,
  intervalMs = 500,
) {
  if (!Number.isSafeInteger(limitMs) || limitMs < 1 || limitMs > 600000)
    throw new Error('Plazo AWS inválido (1–600000 ms)')
  const signal = AbortSignal.timeout(limitMs)
  try {
    while (!signal.aborted) {
      const result = await read(signal)
      if (result !== undefined && !signal.aborted) return result
      await delay(intervalMs, undefined, { signal })
    }
  } catch (error) {
    if (!signal.aborted) throw error
  }
  throw new Error('AWS: se agotó el plazo')
}
