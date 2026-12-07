import { isCancel } from '@clack/prompts'

export const workModes = [
  { value: 'seed', label: 'Utilizar una plantilla de automatización',
    hint: 'Elegí un framework del catálogo para comenzar a trabajar.' },
  { value: 'adopt', label: 'Integrar un framework existente',
    hint: 'Incorporá Nexo respetando la estructura y las tecnologías de tu proyecto.' },
  { value: 'libre', label: 'Trabajar con QA funcional',
    hint: 'Utilizá las capacidades de Nexo sin necesidad de contar con un framework de automatización.' },
]

// Convierte la cancelación del prompt en una interrupción del flujo.
export function answer<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) throw new Error('Operación cancelada.')
  return value as Exclude<T, symbol>
}
