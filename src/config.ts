export type DelegationMode = 'auto' | 'off'
export const defaultDelegation: DelegationMode = 'auto'

export function validDelegation(value: unknown): value is DelegationMode {
  return value === 'auto' || value === 'off'
}

// Conserva el comando de versiones anteriores sin leer ni modificar el perfil del usuario.
export function configure() {
  return 'El catálogo oficial viene incluido con Nexo. Ejecutá nexo init para elegir una plantilla.'
}
