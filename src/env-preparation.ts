import { parseEnv } from 'node:util'
import { dirname, join } from 'node:path'
import { appendLocalEntries, statIfPresent } from './install.js'
import { localFile } from './local-files.js'
import { privateDir, writePrivate } from './private.js'
import { gitRead } from './git-repo.js'
import { refreshInventory } from './capabilities.js'
import { isEnvFile, privateEnv } from './project-signals.js'

async function excluded(root: string, file: string) {
  let dir = root
  while (!await statIfPresent(join(dir, '.git'))) {
    if (dirname(dir) === dir) {
      // Sin índice Git, prepará únicamente el archivo local protegido por las reglas de Nexo.
      if (file !== privateEnv) return false
      return (await localFile(root, '.nexo/local/.gitignore'))?.toString().trimEnd().split(/\r?\n/).at(-1) === '*'
    }
    dir = dirname(dir)
  }
  try {
    return !gitRead(root, ['ls-files', '--cached', '--', file]) && !!gitRead(root, ['check-ignore', '--', file])
  } catch { return false }
}

interface LoaderDecision { environment: string; file: string; sources: Record<string, string> }

// Prepara variables vacías en el entorno privado preservando valores existentes.
export async function prepareVariables(root: string, input: Record<string, unknown>) {
  if (input.requiredVariables === undefined && input.configurationNeed === undefined) return
  const names = input.requiredVariables ?? []
  if (!Array.isArray(names) || !names.every(n => typeof n === 'string' && /^[A-Za-z_][A-Za-z_0-9]{0,127}$/.test(n)))
    throw new Error('Indicá solo los nombres de variables que requiere este cliente.')
  const inventory = await refreshInventory(root)
  const config = inventory.result.configuration
  const need = input.configurationNeed
  const required = new Set<string>(names)
  if (need !== undefined && !['web-url', 'postgres-url'].includes(String(need))) throw new Error('Revisá el requisito del caso.')
  if (need && !required.size) {
    const candidates = config.required.filter(n => need === 'web-url' ? /(?:BASE|WEB|FRONTEND|APP)_URL$/i.test(n) : /DATABASE_URL$|POSTGRES(?:QL)?_(?:URL|DSN)$|^PGURI$/i.test(n))
    if (candidates.length > 1 || !candidates.length && need === 'postgres-url' && config.connectionVariables.length)
      throw new Error('Confirmá qué variables utiliza este cliente: ' + (candidates.length ? candidates : config.connectionVariables).join(', '))
    required.add(candidates[0] ?? (need === 'web-url' ? 'BASE_URL' : 'DATABASE_URL'))
  }
  if (!required.size) return
  const variables = [...required]
  const webVariable = need === 'web-url' && variables.length === 1 ? variables[0] : undefined
  if (variables.every(name => process.env[name]?.trim()))
    return { variables, file: undefined, browserUrl: webVariable ? process.env[webVariable] : undefined }
  const candidates = config.loaders
  const scope = typeof input.environment === 'string' ? input.environment : ''
  const sources = Object.fromEntries(config.mechanisms.filter(path => inventory.versions[path]).map(path => [path, inventory.versions[path]]))
  const record = await localFile(root, privateDir + 'env-files.json')
  const decisions: LoaderDecision[] = JSON.parse(record?.toString() ?? '[]')
  const prior = decisions.find(d => d.environment === scope && JSON.stringify(d.sources) === JSON.stringify(sources))
  const requested = input.envFile ?? prior?.file
  const confirmed = typeof requested === 'string' && (prior?.file === requested || input.envFileConfirmed === true)
  if (requested !== undefined && (typeof requested !== 'string' || !isEnvFile(requested) || !confirmed && !candidates.includes(requested)))
    throw new Error('Verificá qué archivo local carga el cliente del proyecto.')
  if (!requested && candidates.length > 1) throw new Error('Confirmá qué archivo usa el caso: ' + candidates.join(', '))
  if (!requested && config.customLoader && !candidates.length) throw new Error('Confirmá cómo carga el entorno este cliente para configurar ' + variables.join(', ') + '.')
  const convention = candidates.length > 0 || config.mechanisms.some(path => path.startsWith('.env'))
  let file = requested as string | undefined ?? candidates[0] ?? '.env'
  if (file === privateEnv && convention && !confirmed && !candidates.includes(file)) throw new Error('Confirmá un archivo compatible con el cliente del proyecto.')
  if (!requested && !convention && !await excluded(root, file)) file = privateEnv
  if (input.envFileConfirmed === true && scope && prior?.file !== file) {
    await refreshInventory(root, root, 'qa', file)
    await writePrivate(root, 'env-files', [...decisions.filter(d => d.environment !== scope), { environment: scope, file, sources }], record ?? null)
  }
  const original = await localFile(root, file)
  const current = parseEnv(original?.toString() ?? '')
  const missing = [...required].filter(name => !(process.env[name] ?? current[name])?.trim())
  if (!missing.length) return { file, variables, browserUrl: webVariable ? process.env[webVariable] ?? current[webVariable] : undefined }
  const message = 'Falta configurar ' + missing.join(', ') + ' en ' + file + '.'
  if (!await excluded(root, file))
    throw new Error(message + ' Confirmá un archivo compatible excluido de Git o configurá las variables en el proceso local.')
  const absent = missing.filter(name => !Object.hasOwn(current, name))
  if (absent.length) {
    const before = original?.toString('utf8') ?? ''
    const eol = before.includes('\r\n') ? '\r\n' : '\n'
    const suffix = (before && !before.endsWith('\n') ? eol : '') + absent.map(name => name + '=' + eol).join('')
    const after = parseEnv(before + suffix)
    if (original && !Buffer.from(before).equals(original) || absent.some(name => after[name] !== ''))
      throw new Error(message + ' Revisá el formato del archivo local antes de completarlo.')
    await appendLocalEntries(root, file, original, suffix, () => excluded(root, file))
    await refreshInventory(root)
  }
  const overrides = missing.filter(name => Object.hasOwn(process.env, name) && !process.env[name]?.trim())
  if (overrides.length) throw new Error(message + ' Revisá las variables vacías que tienen prioridad en el proceso local: ' + overrides.join(', ') + '.')
  throw new Error(message + ' Completá los valores localmente y retomá este caso.')
}
