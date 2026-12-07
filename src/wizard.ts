import { checkText, type Check } from './checks.js'
import * as clack from '@clack/prompts'
import { answer } from './ui.js'

interface Option<V extends string = string> { value: V; label: string; hint?: string; action?: 'retry' | 'continue' | 'cancel' }
interface Choice<V extends string> { message: string; options: readonly Option<V>[]; initialValue?: V }
interface Multiple<V extends string> extends Choice<V> { required: boolean; initialValues?: V[] }
interface Text { required?: boolean; browseFolders?: boolean; message: string; defaultValue?: string; placeholder?: string; validate?: (value: string) => string | void }
interface Confirmation { message: string; initialValue: boolean }

export type Question =
  | ({ kind: 'select' } & Choice<string>)
  | ({ kind: 'multiselect' } & Multiple<string>)
  | ({ kind: 'text' } & Text)
  | ({ kind: 'confirm' } & Confirmation)

export type NoticeStatus = 'ok' | 'warn' | 'block'

export interface Interaction {
  readonly graphical?: boolean
  checks?(checks: Check[]): void
  ask(question: Question): Promise<unknown>
  note(message: string, status?: NoticeStatus): void
}

// Valida también del lado del flujo para que una interfaz no pueda ampliar las opciones.
export function answerError(q: Question, value: unknown): string | undefined {
  const invalid = 'Elegí una de las opciones disponibles.'
  switch (q.kind) {
    case 'select': return q.options.some(o => o.value === value) ? undefined : invalid
    case 'multiselect':
      if (!Array.isArray(value) || value.some(v => !q.options.some(o => o.value === v)) || new Set(value).size !== value.length) return invalid
      return q.required && !value.length ? 'Elegí al menos una opción.' : undefined
    case 'confirm': return typeof value === 'boolean' ? undefined : 'Confirmá si querés continuar.'
    case 'text':
      if (typeof value !== 'string' || value.length > 8192 || value.includes('\0')) return 'Revisá el texto ingresado.'
      if (!value.trim() && q.required !== false) return 'Completá este campo.'
      return q.validate?.(value) || undefined
  }
}

export const terminal: Interaction = {
  note: message => console.log(message),
  async ask(q) {
    switch (q.kind) {
      case 'select': return answer(await clack.select({ ...q, options: [...q.options] }))
      case 'multiselect': {
        const values = answer(await clack.multiselect({ ...q, options: [...q.options] }))
        return values.filter(value => q.options.some(o => o.value === value))
      }
      case 'text': return answer(await clack.text({ ...q, validate: value => answerError(q, value || q.defaultValue || '') }))
      case 'confirm': return answer(await clack.confirm(q))
    }
  }
}

// Cada flujo conserva su interfaz, incluso si hay más de un wizard en el proceso.
export function wizard(interaction: Interaction) {
  async function ask(q: Question) {
    const value = await interaction.ask(q)
    const reason = answerError(q, value)
    if (reason) throw new Error(reason)
    return value
  }
  return {
    get graphical() { return Boolean(interaction.graphical) },
    checks(checks: Check[]) {
      if (interaction.checks) interaction.checks(checks)
      else for (const check of checks) interaction.note(checkText(check))
    },
    note: (message: string, status?: NoticeStatus) => interaction.note(message, status),
    async select<const V extends string>(q: Choice<V>) {
      const value = await ask({ ...q, kind: 'select' })
      return q.options.find(o => o.value === value)!.value
    },
    async multiselect<const V extends string>(q: Multiple<V>) {
      const values = await ask({ ...q, kind: 'multiselect' }) as string[]
      return values.map(value => q.options.find(o => o.value === value)!.value)
    },
    async text(q: Text) { return await ask({ ...q, kind: 'text' }) as string },
    async confirm(q: Confirmation) { return await ask({ ...q, kind: 'confirm' }) as boolean }
  }
}

export const terminalWizard = wizard(terminal)
export type Wizard = ReturnType<typeof wizard>
