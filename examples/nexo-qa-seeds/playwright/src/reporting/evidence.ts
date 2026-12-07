import { operations, type Evidence } from '../http/client.js'
export function safeEvidence(event: Evidence) {
  return {
    method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(event.method)
      ? event.method
      : undefined,
    operation: operations.includes(event.operation) ? event.operation : undefined,
    status:
      Number.isInteger(event.status) && event.status >= 100 && event.status <= 599
        ? event.status
        : undefined,
    durationMs:
      Number.isSafeInteger(event.durationMs) && event.durationMs >= 0
        ? event.durationMs
        : undefined,
  }
}
