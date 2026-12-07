import { Ajv2020 } from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import { object, responseSchema, type Contract, type ObjectMap } from './document.js'

export type Target =
  | { method: string; path: string; status: number; mediaType?: string }
  | { component: string }
  | { schema: ObjectMap }
export function validateContract(value: unknown, doc: Contract, target: Target) {
  const components = doc.components ?? {}
  let schema: ObjectMap
  if ('component' in target) schema = object(object(components.schemas)[target.component])
  else if ('schema' in target) schema = object(target.schema)
  else schema = responseSchema(doc, target.method, target.path, target.status, target.mediaType)
  const ajv = new Ajv2020({ strict: true, allErrors: true, logger: false })
  formats.default(ajv)
  ajv.addKeyword('components')
  // El compilador sin loadSchema sólo resuelve referencias en este documento.
  let validate
  try {
    validate = ajv.compile({ components, allOf: [schema] })
  } catch {
    throw new Error('OPENAPI: esquema, keyword, formato o referencia no compatible')
  }
  if ('$async' in validate) throw new Error('OPENAPI: esquema asíncrono no soportado')
  if (validate(value)) return []
  return (validate.errors ?? []).slice(0, 6).map((e) => {
    // schemaPath proviene del documento; instancePath podría contener claves del payload.
    const missing = e.keyword === 'required' ? '/' + e.params.missingProperty : ''
    return e.schemaPath.replace(/^#\/allOf\/0/, '#') + missing + ' (' + e.keyword + ')'
  })
}
