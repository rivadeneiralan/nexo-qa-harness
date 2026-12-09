import type { Check } from './checks.js'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { access, stat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inventory, type Capability } from './capabilities.js'
import { hostPreferences } from './hosts.js'
import { localFile } from './local-files.js'
import { privateDir, writePrivate } from './private.js'
import { readProject } from './project.js'

import { utilities, utilityId, type Utility } from './utility-catalog.js'
export { utilities, utilityId } from './utility-catalog.js'

// Valida la selección privada antes de ofrecer capacidades adicionales.
export async function enabledUtilities(root: string): Promise<Utility[]> {
  const raw = await localFile(root, privateDir + 'utilities.json')
  if (!raw) return []
  const ids = JSON.parse(raw.toString())
  if (!Array.isArray(ids) || !ids.every(utilityId)) throw new Error('Revisá la selección local de utilidades.')
  return ids
}

async function executable(name: string, root?: string) {
  const paths = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)
  if (root) paths.unshift(join(root, 'node_modules', '.bin'))
  const extensions = process.platform === 'win32' ? (name === 'pict' || name === 'adb' ? ['.exe'] : ['.exe', '.cmd']) : ['']
  for (const dir of paths) for (const ext of extensions) {
    const path = join(dir, name + ext)
    try { if ((await stat(path)).isFile()) { await access(path, constants.X_OK); return path } } catch { /* Probá la siguiente ruta. */ }
  }
}

function fakerPath(root: string) {
  try { return createRequire(join(root, 'package.json')).resolve('@faker-js/faker') } catch { return undefined }
}

async function utilityCheck(id: Utility, root: string): Promise<Check> {
  const key = 'utility.' + id
  if (id === 'pict' || id === 'faker') {
    const found = id === 'pict' ? await executable('pict') : fakerPath(root)
    const message = id === 'pict' ? found ? 'Ejecutable detectado.' : 'Falta pict en PATH.' :
      found ? 'Paquete detectado en el proyecto.' : 'Falta el paquete @faker-js/faker en el proyecto.'
    return { id: key, status: found ? 'ok' : 'warn', message, action: found ? undefined : utilities[id].requires }
  }
  if (id === 'playwright-cli') return { id: key, status: 'not-checked',
    message: (await executable(id, root) ? 'CLI detectada.' : 'CLI sin detectar.') + ' Verificá navegador, conexión MCP alternativa y autorización del ambiente en la sesión.' }
  return { id: key, status: 'not-checked', message: (await executable('adb') ? 'ADB detectado.' : 'Android requiere Android Platform Tools y un dispositivo autorizado.') +
    (process.platform === 'darwin' ? ' Verificá Xcode si usás un simulador iOS.' : ' El simulador iOS requiere macOS con Xcode.') + ' Verificá el MCP y el dispositivo en la sesión.' }
}

// Reporta disponibilidad por capacidad sin interpretar mensajes del ejecutable.
export async function utilityChecks(root: string) {
  return Promise.all((await enabledUtilities(root)).map(id => utilityCheck(id, root)))
}

// Contrasta las utilidades elegidas con lo disponible en el proyecto.
export async function utilitiesReport(root: string) {
  const selected = await enabledUtilities(root)
  return Promise.all(selected.map(async id => ({ id, ...utilities[id], status: (await utilityCheck(id, root)).message })))
}

// Habilita o utiliza una capacidad dentro de la selección local del QA.
export async function utilitiesCommand(args: string[], root = process.cwd()) {
  if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
  const [action, target, value] = args
  const enabled = await enabledUtilities(root)
  if (!args.length) return JSON.stringify(await utilitiesReport(root), null, 2)
  if (action === 'for' && args.length === 2) {
    const options = Object.entries(utilities).filter(([, u]) => u.capability === target)
    if (!options.length) throw new Error('Consultá matrix, data, web o mobile.')
    const { capabilities, scripts } = await inventory(root)
    const existing = capabilities.find(c => c.capability === target as Capability)!
    if (target === 'web' && existing.sources.length) {
      return JSON.stringify({ existing, options: [], visibleRunners: scripts.filter(script => script.visible),
        defaultVisible: existing.sources.includes('package.json · @playwright/test') ? 'npx playwright test --headed --workers=1 --retries=0' : null,
        preferences: await hostPreferences(root),
        host: 'Si la sesión no tiene navegador nativo, usá visibleRunners o defaultVisible en modo visible; no lo sustituyas por headless.' }, null, 2)
    }
    return JSON.stringify({ existing, host: 'Comprobá primero las capacidades autorizadas de la sesión.',
      options: existing.sources.length ? [] : options.map(([id, u]) => ({ id, ...u })) }, null, 2)
  }
  if (['enable', 'disable'].includes(action) && args.length === 2 && utilityId(target)) {
    const next = new Set(enabled)
    if (action === 'enable') next.add(target)
    else next.delete(target)
    await writePrivate(root, 'utilities', [...next])
    return action === 'enable' ? 'Selección guardada. ' + (await utilityCheck(target, root)).message : 'Quitamos la utilidad de la selección.'
  }
  if (action === 'matrix' && args.length === 2) {
    if (!enabled.includes('pict')) throw new Error('Primero elegí PICT con nexo utilities enable pict.')
    if (!await localFile(root, target)) throw new Error('Indicá un modelo PICT local con parámetros y restricciones confirmadas.')
    const binary = await executable('pict')
    if (!binary) throw new Error('Falta pict en PATH.')
    const run = spawnSync(binary, [join(root, target)], { cwd: root, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024, windowsHide: true })
    if (run.status !== 0) throw new Error('PICT no generó la matriz. Revisá el modelo y sus restricciones.')
    return run.stdout.trimEnd()
  }
  if (action === 'data' && [3,4].includes(args.length)) {
    if (!enabled.includes('faker')) throw new Error('Primero elegí Faker.js con nexo utilities enable faker.')
    const seed = Number(target), count = Number(value)
    if (!/^\d+$/.test(target) || !Number.isSafeInteger(seed) || !Number.isInteger(count) || count < 1 || count > 1000)
      throw new Error('Indicá una semilla entera y una cantidad entre 1 y 1000.')
    const path = fakerPath(root)
    if (!path) throw new Error('Falta @faker-js/faker en el proyecto.')
    const library = await import(pathToFileURL(path).href)
    const locale = args[3] ?? 'en'
    if (!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(locale) || !Object.hasOwn(library,locale))
      throw new Error('Elegí un locale disponible en la versión de Faker instalada en el proyecto.')
    const faker = new library.Faker({ locale: locale === 'en' ? [library.en] : [library[locale],library.en] })
    faker.seed(seed)
    return JSON.stringify(Array.from({ length: count }, () => ({ id: faker.string.uuid(), name: faker.person.firstName() })), null, 2)
  }
  throw new Error('Usá nexo utilities [for CAPACIDAD|enable ID|disable ID|matrix ARCHIVO|data SEMILLA CANTIDAD [LOCALE]].')
}
