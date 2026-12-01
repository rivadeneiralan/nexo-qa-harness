import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { discover } from './discovery.js'
import { statIfPresent } from './install.js'
import { localFile } from './native.js'
import { readProject } from './project.js'
import { privateDir, writePrivate } from './private.js'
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

export async function inventory(root: string, scope = 'qa') {
  const evidence = new Map<Capability, Set<string>>(capabilities.map(c => [c, new Set()]))
  const add = (c: Capability, source: string) => evidence.get(c)!.add(source)
  const scripts: string[] = [], warnings: string[] = []
  const js = await manifestText(root, 'package.json')
  if (js) {
    try {
      const doc = JSON.parse(js)
      const deps = { ...doc.dependencies, ...doc.devDependencies }
      for (const key of capabilities) for (const name of packages[key] ?? [])
        if (Object.hasOwn(deps, name)) add(key, 'package.json · ' + name)
      scripts.push(...Object.keys(doc.scripts ?? {}).filter(s => /^[\w:-]{1,80}$/.test(s) && /test|e2e|fixture|mock|seed|a11y/i.test(s)))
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

export async function capabilitiesCommand(args: string[], root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args.length === 2 && args[0] === 'repo') {
    const repo = (await readRepos(root)).find(r => r.id === args[1])
    if (!repo) throw new Error('Elegí un repositorio de nexo repos.')
    await verifyRepo(repo)
    return JSON.stringify(await inventory(repo.path, repo.id), null, 2)
  }
  if (args.length && !(args.length === 1 && args[0] === 'refresh')) throw new Error('Usá nexo capabilities [refresh] o nexo capabilities repo ID.')
  const cached = !args.length && await localFile(root, privateDir + 'capabilities.json')
  if (cached) return cached.toString()
  const result = { ...await inventory(root), integrations: Object.fromEntries(['jira', 'azure'].map(name =>
    [name, project.config.integrations?.[name] ? 'configurado; verificá acceso en la sesión' : 'no configurado'])) }
  await writePrivate(root, 'capabilities', result)
  return JSON.stringify(result, null, 2)
}
