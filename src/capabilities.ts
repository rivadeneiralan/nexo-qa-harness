import { projectSignals, type SignalIndex } from './project-signals.js'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { discover } from './discovery.js'
import { applyPlan, pathParts, statIfPresent, type Files } from './install.js'
import { localFile } from './local-files.js'
import { readProject } from './project.js'
import { privateDir, privatePlan, qaInventoryFiles } from './private.js'
import { readRepos, verifyRepo } from './repos.js'

export const capabilities = ['stories', 'changes', 'runner', 'api', 'web', 'mobile', 'data', 'mocks', 'accessibility', 'matrix'] as const
export type Capability = typeof capabilities[number]
const packages: Partial<Record<Capability, string[]>> = {
  runner: ['@playwright/test', 'vitest', 'jest', 'cypress', 'pytest'],
  api: ['@playwright/test', 'supertest', 'axios', 'requests', 'httpx'],
  web: ['@playwright/test', 'playwright', 'cypress', 'selenium'],
  mobile: ['appium', 'detox', 'appium-python-client'],
  data: ['@faker-js/faker', 'faker', 'factory-boy'],
  mocks: ['msw', 'nock', 'responses', 'pytest-mock'],
  accessibility: ['axe-core', '@axe-core/playwright', 'pa11y'],
  matrix: ['allpairspy', 'pict']
}

async function manifestText(root: string, name: string) {
  const path = join(root, name)
  const info = await statIfPresent(path)
  return info?.isFile() && info.size <= 512 * 1024 ? readFile(path, 'utf8') : undefined
}

type RunnerScript = { name: string; visible: boolean }

export async function frameworkInventory(root: string, scope: string) {
  const evidence = new Map<Capability, Set<string>>(capabilities.map(c => [c, new Set()]))
  const add = (c: Capability, source: string) => evidence.get(c)!.add(source)
  const scripts: RunnerScript[] = [], warnings: string[] = []
  const js = await manifestText(root, 'package.json')
  if (js) {
    try {
      const doc = JSON.parse(js)
      const deps = { ...doc.dependencies, ...doc.devDependencies }
      for (const key of capabilities) for (const name of packages[key] ?? [])
        if (Object.hasOwn(deps, name)) add(key, 'package.json · ' + name)
      for (const [name, command] of Object.entries(doc.scripts ?? {})) {
        if (typeof command !== 'string' || !/^[\w:-]{1,80}$/.test(name) || !/test|e2e|fixture|mock|seed|a11y|chrome|browser|headed|visible|ui/i.test(name)) continue
        const visible = /(?:^|\s)--(?:headed|ui)(?=\s|$)|\bheadless\s*[:=]\s*false\b/.test(command)
        scripts.push({ name, visible })
      }
    } catch { warnings.push('Revisá el formato de package.json.') }
  }
  for (const file of ['requirements.txt', 'pyproject.toml']) {
    const data = await manifestText(root, file)
    if (!data) continue
    for (const key of capabilities) for (const name of packages[key] ?? []) {
      if (!/^[a-z-]+$/.test(name)) continue
      const match = new RegExp('(?:^|["\\x27])' + name + '(?=[<>=~!\\[;"\\x27\\s]|$)', 'mi')
      if (match.test(data)) add(key, file + ' · ' + name)
    }
  }
  const discovery = await discover(root, new Map())
  for (const file of discovery.evidence) {
    if (file.startsWith('playwright.config.')) for (const key of ['runner', 'web', 'api'] as const) add(key, file)
    if (file === 'pytest.ini') add('runner', file)
  }
  for (const [key, path] of [['data', 'fixtures'], ['data', 'factories'], ['mocks', '__mocks__'], ['api', 'clients'],
    ['data', 'tests/fixtures'], ['data', 'conftest.py'], ['matrix', 'pict-model.txt']] as const) {
    const parent = path.includes('/') ? await statIfPresent(join(root, 'tests')) : undefined
    if (path.includes('/') && !parent?.isDirectory()) continue
    const entry = await statIfPresent(join(root, path))
    if (entry && (entry.isFile() || entry.isDirectory())) add(key, path)
  }
  if (await statIfPresent(join(root, '.git'))) add('changes', 'Git local')
  if (scope === 'qa') add('stories', 'nexo story local')
  const rows = capabilities.map(capability => {
    const sources = [...evidence.get(capability)!]
    const status = capability === 'stories' && scope === 'qa' ? 'disponible' : sources.length ? 'detectado' : 'sin indicios'
    return { capability, status, sources }
  })
  return { scope, capabilities: rows, scripts, warnings,
    host: 'Desconocido desde el CLI. En la sesión actual verificá herramientas, permisos y conexión antes de usar navegador, MCP o CLI.' }
}

const frameworkFiles = ['package.json', 'requirements.txt', 'pyproject.toml', 'pytest.ini', 'playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs',
  'fixtures', 'factories', '__mocks__', 'clients', 'tests/fixtures', 'conftest.py', 'pict-model.txt', '.git']
interface SourceCache {
  index: SignalIndex
  frameworkKey: string
  framework: Omit<Awaited<ReturnType<typeof frameworkInventory>>, 'scripts'> & { scripts: (RunnerScript | string)[] }
}

async function collect(root: string, scope: string, previous?: SourceCache, additional?: string) {
  const extra = new Set(previous?.index.extra)
  if (additional) extra.add(additional)
  const { index, resources, sources, configuration } = await projectSignals(root, previous?.index, [...extra])
  const structure = await Promise.all(frameworkFiles.map(async path => {
    if (index.files[path]) return index.files[path].stamp
    if (path.startsWith('tests/') && !(await statIfPresent(join(root, 'tests')))?.isDirectory()) return false
    const info = await statIfPresent(join(root, path))
    return !!info && !info.isSymbolicLink()
  }))
  // El nuevo formato requiere releer el manifest aunque su huella siga igual.
  const frameworkKey = 'scripts-v2:' + JSON.stringify(structure)
  const framework = previous?.frameworkKey === frameworkKey ? previous.framework : await frameworkInventory(root, scope)
  if (framework.warnings.includes('Revisá el formato de package.json.') && previous) {
    framework.scripts = previous.framework.scripts
    if (!framework.warnings.includes('Los scripts del último manifest legible requieren confirmación.'))
      framework.warnings.push('Los scripts del último manifest legible requieren confirmación.')
  }
  const rows = structuredClone(framework.capabilities)
  for (const [capability, path] of sources) {
    const row = rows.find(r => r.capability === capability)!
    if (!row.sources.includes(path)) row.sources.push(path)
    if (row.status === 'sin indicios') row.status = 'detectado'
  }
  const scripts = framework.scripts.map(script => typeof script === 'string' ? { name: script, visible: false } : script)
  return { cache: { index, frameworkKey, framework: { ...framework, scripts } }, result: { ...framework, scripts, capabilities: rows, resources, configuration } }
}

// Reutiliza el inventario disponible para el alcance solicitado.
export async function inventory(root: string, scope = 'qa') {
  return (await collect(root, scope)).result
}

export const cacheName = (scope: string) => scope === 'qa' ? qaInventoryFiles.sources : 'sources-' + scope

// Prepara el relevamiento y sus originales para que setup pueda mostrar los cambios pendientes.
export async function planInventoryRefresh(qa: string, root = qa, scope = 'qa', additional?: string) {
  const name = cacheName(scope)
  const previous = await localFile(qa, privateDir + name + '.json')
  const { cache, result } = await collect(root, scope, previous && JSON.parse(previous.toString()), additional)
  const project = await readProject(qa)
  const output = { ...result, integrations: Object.fromEntries((['jira', 'azure'] as const).map(name =>
    [name, project?.config.integrations?.[name] ? 'configurado; verificá acceso en la sesión' : 'no configurado'])) }
  const files: Files = new Map(), originals: Files = new Map()
  const outputName = scope === 'qa' ? qaInventoryFiles.capabilities : 'capabilities-' + scope
  const stored = await localFile(qa, privateDir + outputName + '.json')
  for (const [key, old, data] of [[name, previous, cache], [outputName, stored, output]] as const) {
    if (JSON.stringify(data, null, 2) + '\n' === old?.toString()) continue
    await privatePlan(qa, key, data, files, originals)
    const path = privateDir + key + '.json'
    if (old) originals.set(path, old)
    else originals.delete(path)
  }
  return { files, originals, result: output, versions: Object.fromEntries(Object.entries(cache.index.files).map(([path, entry]) => [path, entry.stamp])) }
}

// Fuera del wizard el relevamiento guarda directamente las referencias locales.
export async function refreshInventory(qa: string, root = qa, scope = 'qa', additional?: string) {
  const { files, originals, result, versions } = await planInventoryRefresh(qa, root, scope, additional)
  await applyPlan(qa, files, originals)
  return { result, versions }
}

// Señala fuentes nuevas, retiradas o con una huella diferente.
export function changedSources(previous: Record<string, string>, current: Record<string, string>) {
  return [...new Set([...Object.keys(previous), ...Object.keys(current)])].filter(path => previous[path] !== current[path])
}

// Delimita el relevamiento al proyecto o al clon seleccionado por el QA.
export async function capabilitiesCommand(args: string[], root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  let additional: string | undefined
  if (args.at(-2) === 'track') {
    additional = args.at(-1)!
    pathParts(additional)
    if (!/\.(?:md|[cm]?[jt]sx?|py|json|ya?ml|toml|ini|csv)$/.test(additional) || /(?:^|\/)(?:\.nexo|\.env|secrets?|credentials?)(?:[./]|$)/i.test(additional))
      throw new Error('Elegí la fuente de configuración o prueba que consultaste.')
    args = args.slice(0, -2)
  }
  if (args.length === 2 && args[0] === 'repo') {
    const repo = (await readRepos(root)).find(r => r.id === args[1])
    if (!repo) throw new Error('Elegí un repositorio de nexo repos.')
    await verifyRepo(repo)
    const { result, versions } = await refreshInventory(root, repo.path, repo.id, additional)
    const baseline = await localFile(root, privateDir + 'discovery.json')
    const reviewed = baseline && JSON.parse(baseline.toString()).versions?.[repo.id]
    const changed = reviewed ? changedSources(reviewed, versions) : []
    return JSON.stringify({ ...result, discovery: { status: !reviewed ? 'inicial' : changed.length ? 'revisión parcial' : 'vigente', changed } }, null, 2)
  }
  if (args.length && !(args.length === 1 && args[0] === 'refresh')) throw new Error('Usá nexo capabilities [refresh] o nexo capabilities repo ID.')
  return JSON.stringify((await refreshInventory(root, root, 'qa', additional)).result, null, 2)
}
