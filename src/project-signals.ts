import { readdir } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { pathParts, statIfPresent } from './install.js'
import { localFile } from './local-files.js'
import type { Capability } from './capabilities.js'

export const privateEnv = '.nexo/local/.env'
// Reconoce nombres de configuración de entorno durante el discovery.
export function isEnvFile(name: string) {
  if (name === privateEnv) return true
  if (!/^(?:[\w-]+\/)*\.env(?:\.[\w-]+)*$/.test(name) || /\.(?:example|sample|template)$/.test(name)) return false
  try { pathParts(name); return true } catch { return false }
}
const examples = ['.env.example', '.env.sample', '.env.template']
const roots = ['tests', 'src', 'test', 'e2e', 'clients', 'helpers', 'fixtures', 'factories', 'reporters', 'scripts', 'config', '.agents/skills', '.claude/skills', '.github/workflows']
const fixed = ['AGENTS.md', 'CLAUDE.md', 'README.md', 'testing.md', 'package.json', 'requirements.txt', 'pyproject.toml', 'pytest.ini', 'conftest.py',
  'playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'cypress.config.ts', 'cypress.config.js', '.gitlab-ci.yml', 'azure-pipelines.yml', ...examples]

interface Facts { variables: string[]; loaders: string[]; customLoader: boolean; hints: string[] }
interface Entry { stamp: string; facts: Facts }
export interface SignalIndex { files: Record<string, Entry>; directories: Record<string, { stamp: string; children: string[] }>; extra: string[] }
const emptyFacts = (): Facts => ({ variables: [], loaders: [], customLoader: false, hints: [] })

async function safeStat(root: string, path: string) {
  let current = root
  const parts = pathParts(path)
  for (const part of parts.slice(0, -1)) {
    current = join(current, part)
    if (!(await statIfPresent(current))?.isDirectory()) return
  }
  return statIfPresent(join(current, parts.at(-1)!))
}

function inspect(path: string, code: string): Facts {
  const facts = emptyFacts()
  if (examples.includes(path)) {
    facts.variables = Object.keys(parseEnv(code))
    return facts
  }
  if (/\.(md|csv|jsonl)$/i.test(path)) return facts
  if (path === 'package.json') {
    try { code = Object.values(JSON.parse(code).scripts ?? {}).filter(s => typeof s === 'string').join('\n') }
    catch { return facts }
  }
  for (const m of code.matchAll(/(?:process\.env\.|(?:os\.getenv\(|os\.environ(?:\.get\(|\[)|process\.env\[)\s*["'])([A-Za-z_][A-Za-z_0-9]*)/g)) facts.variables.push(m[1])
  for (const m of code.matchAll(/(?:--env-file(?:=|\s+)|load_dotenv\(\s*|loadEnvFile\(\s*|dotenv\.config\(\s*\{\s*path:\s*)['"]?(?:\.\/)?((?:[\w.-]+\/)*\.env(?:\.[\w-]+)*)(?=['"\s,})]|$)/g))
    if (isEnvFile(m[1])) facts.loaders.push(m[1])
  if (/dotenv\/config|dotenv\.config\(\s*\)|load_dotenv\(\s*\)|loadEnvFile\(\s*\)/.test(code)) facts.loaders.push('.env')
  facts.customLoader = /--env-file|dotenv\.config\(|load_dotenv\(|loadEnvFile\(/.test(code) && !facts.loaders.length
  if (/\b(?:baseURL|base_url|endpoint|url)\s*[:=]\s*['"]https?:\/\//i.test(code)) facts.hints.push('URL explícita')
  if (/\b(?:postgres(?:ql)?):\/\//i.test(code)) facts.hints.push('conexión PostgreSQL')
  if (/storageState|httpCredentials|loginRequired|oauth|signIn\(/i.test(code)) facts.hints.push('autenticación')
  if (/\b(?:environment|ambiente|env)\s*[:=]\s*['"]?(?:qa|staging|test|sandbox|local)\b/i.test(code)) facts.hints.push('ambiente de prueba')
  return facts
}

// Releva requisitos y mecanismos locales preservando los valores privados.
export async function projectSignals(root: string, previous?: SignalIndex, extra = previous?.extra ?? []) {
  const index: SignalIndex = { files: {}, directories: {}, extra }
  const paths = new Set([...fixed, ...extra.filter(path => !isEnvFile(path))])
  const manifest = await localFile(root, '.nexo/managed.json')
  const managed: Record<string, string> = manifest ? JSON.parse(manifest.toString()).resources ?? {} : {}
  const queue = [...roots]
  let visited = 0
  while (queue.length && visited < 320) {
    const folder = queue.shift()!
    const stat = await safeStat(root, folder)
    if (!stat?.isDirectory()) continue
    const stamp = [stat.ino, stat.mtimeMs, stat.ctimeMs].join('/')
    const old = previous?.directories[folder]
    const children = old?.stamp === stamp ? old.children : (await readdir(join(root, folder), { withFileTypes: true }))
      .filter(e => !e.isSymbolicLink() && !e.name.startsWith('.') && !/node_modules|__pycache__|credentials|secrets/i.test(e.name))
      .map(e => e.name + (e.isDirectory() ? '/' : '')).sort().slice(0, 320)
    index.directories[folder] = { stamp, children }
    for (const child of children) {
      if (++visited > 320) break
      const path = folder + '/' + child
      if (child.endsWith('/')) {
        if (path.split('/').length <= 5) queue.push(path.slice(0, -1))
      } else if (!Object.hasOwn(managed, path) && /\.(?:[cm]?[jt]sx?|py|ya?ml|json|csv)$|\/SKILL\.md$/.test(path)) paths.add(path)
    }
  }
  const resources: string[] = [], sources: [Capability, string][] = []
  const requirements = new Map<string, Set<string>>()
  const add = (name: string, source: string) => {
    if (!/^[A-Za-z_][A-Za-z_0-9]{0,127}$/.test(name)) return
    const evidence = requirements.get(name) ?? new Set()
    evidence.add(source)
    requirements.set(name, evidence)
  }
  const loaders = new Set<string>()
  const mechanisms = new Set<string>()
  const hints: { source: string; hint: string; variable?: string }[] = []
  for (const path of paths) {
    const stat = await safeStat(root, path)
    if (!stat?.isFile()) continue
    const stamp = [stat.ino, stat.mtimeMs, stat.ctimeMs, stat.size].join('/')
    const prior = previous?.files[path]
    const facts = prior?.stamp === stamp ? prior.facts : stat.size <= 256 * 1024 ? inspect(path, (await localFile(root, path))!.toString()) : emptyFacts()
    index.files[path] = { stamp, facts }
    for (const name of facts.variables) add(name, path)
    for (const loader of facts.loaders) loaders.add(loader)
    if (examples.includes(path) || facts.loaders.length || facts.customLoader) mechanisms.add(path)
    for (const hint of facts.hints) hints.push({ source: path, hint })
    if (/fixture|factor|client|helper|reporter|\/SKILL\.md$|scripts\//i.test(path)) resources.push(path)
    if (/fixture|factor|database|repository|db[-_.]/i.test(path)) sources.push(['data', path])
    if (/client|request|http/i.test(path)) sources.push(['api', path])
  }
  const envFiles = new Map<string, Record<string, string | undefined>>()
  for (const file of new Set(['.env', privateEnv, ...loaders, ...extra.filter(isEnvFile)])) {
    const stat = await safeStat(root, file)
    if (!stat?.isFile() || stat.size > 256 * 1024) continue
    mechanisms.add(file)
    const values = parseEnv((await localFile(root, file))!.toString())
    envFiles.set(file, values)
    for (const [name, value] of Object.entries(values)) {
      add(name, file)
      if (!value?.trim()) continue
      if (/^https?:\/\//i.test(value)) hints.push({ source: file, hint: 'URL configurada', variable: name })
      else if (/^postgres(?:ql)?:\/\//i.test(value)) hints.push({ source: file, hint: 'conexión PostgreSQL', variable: name })
      else if (/^(?:NODE_ENV|ENVIRONMENT|QA_ENV|TEST_ENV)$/.test(name)) hints.push({ source: file, hint: 'ambiente declarado', variable: name })
    }
  }
  const variables = [...requirements].sort(([a], [b]) => a.localeCompare(b)).map(([name, evidence]) => {
    const states = [...envFiles].filter(([, env]) => Object.hasOwn(env, name))
      .map(([file, env]) => ({ file, state: env[name]?.trim() ? 'presente' : 'vacía' }))
    const processValue = Object.hasOwn(process.env, name) ? process.env[name] : undefined
    const applicable = states.filter(s => loaders.size ? loaders.has(s.file) : true)
    const state = processValue !== undefined ? (processValue.trim() ? 'presente' : 'vacía') :
      applicable.some(s => s.state === 'presente') ? 'presente' : applicable.length ? 'vacía' : 'ausente'
    return { name, sources: [...evidence], state, files: states }
  })
  const required = variables.map(v => v.name).sort()
  const missing = variables.filter(v => v.state !== 'presente').map(v => v.name).sort()
  return { index, resources, sources, configuration: {
    mechanisms: [...mechanisms], loaders: [...loaders], customLoader: Object.values(index.files).some(f => f.facts.customLoader),
    hints, variables, connectionVariables: required.filter(n => /DATABASE|(?:^|_)DB(?:_|$)|DSN|CONNECTION|^PG(?:HOST|USER|PASSWORD|DATABASE|PORT)$/i.test(n)),
    dotenv: envFiles.has('.env'), required, missing, status: missing.length ? 'incompleta' : required.length ? 'presente' : 'sin indicios',
    connection: 'sin verificar'
  } }
}
