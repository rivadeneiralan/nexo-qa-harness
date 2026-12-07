import { environment, type Settings } from '../config/environment.js'
export type TokenProvider = (role: string) => Promise<string>
export function tokens(settings: Settings = process.env, login?: TokenProvider) {
  function configured(role: string, kind: string) {
    if (!/^[a-z][a-z0-9_]*$/i.test(role)) throw new Error('Rol inválido')
    const key = ['QA', environment(settings), role, kind].join('_').toUpperCase()
    const value = settings[key]
    if (!value) throw new Error('CONFIGURACION: falta ' + key)
    return value
  }
  return {
    absent: undefined,
    invalid: 'invalid-synthetic-token',
    valid: async (role: string) => (login ? login(role) : configured(role, 'TOKEN')),
    expired: (role: string) => configured(role, 'EXPIRED_TOKEN'),
  }
}
