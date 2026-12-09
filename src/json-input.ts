// Distingue objetos con campos de listas y valores escalares recibidos.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export type Input = Record<string, unknown>
export type MutationInput = Input | Input[]

async function readJson(): Promise<unknown> {
  if (process.stdin.isTTY) throw new Error('Ingresá el objeto JSON por entrada estándar.')
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  let raw: unknown
  try { raw = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new Error('No pudimos leer la respuesta JSON. Revisá el formato y volvé a intentarlo.') }
  return raw
}

export async function readInput() {
  const raw = await readJson()
  if (!isRecord(raw)) throw new Error('Ingresá un objeto JSON por entrada estándar.')
  return raw
}

// Conservá la forma original para distinguir un objeto de un lote de un solo elemento.
export async function readInputs(raw: unknown = undefined): Promise<Input[]> {
  const value = raw === undefined ? await readJson() : raw
  const rows = Array.isArray(value) ? value : [value]
  if (!rows.length) throw new Error('Ingresá al menos un objeto en el lote.')
  return rows.map((row, i) => {
    if (!isRecord(row)) throw new Error((Array.isArray(value) ? 'Elemento ' + (i + 1) + ': ' : '') + 'Ingresá un objeto JSON por entrada estándar.')
    return row
  })
}

export async function readMutation(): Promise<MutationInput> {
  const raw = await readJson()
  const rows = await readInputs(raw)
  return Array.isArray(raw) ? rows : rows[0]
}

// Aplica en orden sobre el estado en memoria. El llamador persiste tras validar todo el lote.
export async function applyInputs<T>(input: MutationInput, apply: (row: Input) => T | Promise<T>) {
  const results: T[] = []
  const batch = Array.isArray(input)
  for (const row of batch ? input : [input]) {
    try { results.push(await apply(row)) }
    catch (error) {
      if (!batch) throw error
      throw new Error('Elemento ' + (results.length + 1) + ': ' + (error instanceof Error ? error.message : String(error)), { cause: error })
    }
  }
  return results
}
