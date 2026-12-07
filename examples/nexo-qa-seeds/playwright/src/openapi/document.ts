import { readFile } from 'node:fs/promises'
import { parse } from 'yaml'
import { serviceUrl, environment, type Settings } from '../config/environment.js'
export type ObjectMap = Record<string, unknown>
export function object(value: unknown): ObjectMap {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('OPENAPI: falta un objeto del contrato')
  return value as ObjectMap
}
export interface Contract {
  openapi: string
  paths: ObjectMap
  components?: ObjectMap
}
export function parseDocument(text: string): Contract {
  const doc = object(parse(text, { maxAliasCount: 20 }))
  if (doc.openapi !== '3.1.0' || doc.jsonSchemaDialect !== undefined)
    throw new Error('OPENAPI: se requiere OpenAPI 3.1.0 con dialecto por defecto')
  return {
    openapi: doc.openapi,
    paths: object(doc.paths),
    components: doc.components === undefined ? undefined : object(doc.components),
  }
}
const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']
export function operations(doc: Contract) {
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    Object.entries(object(item))
      .filter(([method]) => methods.includes(method))
      .map(([method, op]) => ({
        method: method.toUpperCase(),
        path,
        statuses: Object.keys(object(object(op).responses)),
      })),
  )
}
export function responseSchema(
  doc: Contract,
  method: string,
  path: string,
  status: number,
  mediaType = 'application/json',
) {
  if (!methods.includes(method.toLowerCase())) throw new Error('OPENAPI: método no soportado')
  const item = doc.paths[path]
  if (!item || !object(item)[method.toLowerCase()])
    throw new Error('OPENAPI: operación inexistente')
  const responses = object(object(object(item)[method.toLowerCase()]).responses)
  if (!responses[String(status)]) throw new Error('OPENAPI: status sin respuesta publicada')
  const response = object(responses[String(status)])
  if (!/^application\/(?:json|[\w.+-]+\+json)$/i.test(mediaType))
    throw new Error('OPENAPI: se requiere un media type JSON')
  const content = object(response.content)[mediaType]
  if (!content) throw new Error('OPENAPI: media type sin publicar')
  if (!object(content).schema) throw new Error('OPENAPI: falta el schema de respuesta')
  return object(object(content).schema)
}
const sample = new URL('./catalog.yaml', import.meta.url)
export class ContractLoader {
  private cache = new Map<string, Promise<Contract>>()
  constructor(private fetchDocument: typeof fetch = fetch) {}
  load(file: URL = sample, settings: Settings = process.env) {
    const key = JSON.stringify([environment(settings), file.href])
    const cached = this.cache.get(key)
    if (cached) return cached
    if (this.cache.size >= 16) this.cache.delete(this.cache.keys().next().value!)
    const result = this.read(file, settings).catch(() => {
      if (this.cache.get(key) === result) this.cache.delete(key)
      throw new Error('OPENAPI: no se pudo cargar el documento autorizado')
    })
    this.cache.set(key, result)
    return result
  }
  private async read(file: URL, settings: Settings) {
    if (file.protocol === 'file:') return parseDocument(await readFile(file, 'utf8'))
    if (file.href !== serviceUrl('openapi', settings)) throw new Error('URL sin configurar')
    const response = await this.fetchDocument(file, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('Respuesta OpenAPI inválida')
    return parseDocument(await response.text())
  }
}
export const contracts = new ContractLoader()
