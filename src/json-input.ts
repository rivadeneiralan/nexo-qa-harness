// Distingue objetos con campos de listas y valores escalares recibidos.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Exige un objeto JSON antes de entregar datos de stdin al comando.
export async function readInput() {
  if (process.stdin.isTTY) throw new Error('Ingresá el objeto JSON por entrada estándar.')
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  let raw: unknown
  try { raw = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new Error('No pudimos leer la respuesta JSON. Revisá el formato y volvé a intentarlo.') }
  if (!isRecord(raw)) throw new Error('Ingresá un objeto JSON por entrada estándar.')
  return raw
}
