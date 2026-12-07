export type Settings = Readonly<Record<string, string | undefined>>
export function environment(settings: Settings = process.env) {
  const name = settings.QA_ENV || 'local'
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error('CONFIGURACION: QA_ENV inválido')
  return name
}
export function serviceUrl(service: string, settings: Settings = process.env) {
  const key = service.toUpperCase()
  if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error('Servicio inválido')
  const scoped = 'QA_' + environment(settings).toUpperCase() + '_' + key + '_URL'
  const value = settings['QA_' + key + '_URL'] || settings[scoped]
  if (!value) throw new Error('CONFIGURACION: falta ' + scoped)
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('CONFIGURACION: URL inválida')
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  )
    throw new Error('CONFIGURACION: usá HTTPS o loopback sin credenciales ni query')
  return url.toString()
}
export function authorizeWrite(scope: 'AWS' | 'DB', settings: Settings = process.env) {
  const env = environment(settings)
  if (!['local', 'test', 'sandbox'].includes(env) || settings['QA_' + scope + '_WRITE_ENV'] !== env)
    throw new Error('CONFIGURACION: escritura de ensayo sin autorización')
}
