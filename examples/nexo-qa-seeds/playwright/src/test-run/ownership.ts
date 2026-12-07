import { randomUUID } from 'node:crypto'
export function qaDataPrefix(runId = process.env.QA_RUN_ID || randomUUID().slice(0, 18)) {
  if (!/^[a-zA-Z0-9-]{1,64}$/.test(runId)) throw new Error('QA_RUN_ID inválido')
  return 'QA-AUTO-' + runId
}
export function testOwner() {
  return qaDataPrefix() + '-' + randomUUID()
}
export function assertOwner(owner: string) {
  if (!/^QA-AUTO-[a-zA-Z0-9-]{1,64}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(owner))
    throw new Error('Se requiere el identificador QA de este intento')
}
