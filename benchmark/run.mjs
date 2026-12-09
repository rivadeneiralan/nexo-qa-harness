import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const suite = JSON.parse(await readFile(new URL('./suite.json', import.meta.url), 'utf8'))
const inputs = new URL('./inputs/', import.meta.url)
const text = value => typeof value === 'string' && value.trim().length > 0

const delegationCase = id => id === 'delegation-auto' || id === 'delegation-off'

async function material(id) {
  const item = suite.cases.find(c => c.id === id)
  if (!item) throw new Error('Elegí un caso de la suite.')
  // La única variable del par es la política que se aplica en la sesión.
  const specimen = delegationCase(id) ? { ...item, id: 'delegation' } : item
  const hash = createHash('sha256').update(JSON.stringify([suite.version, specimen]))
  const files = []
  for (const name of item.files) {
    const data = await readFile(new URL(name, inputs))
    hash.update(name).update(data)
    files.push({ name, data })
  }
  return { item, files, fingerprint: hash.digest('hex') }
}

// Las referencias de prueba se pueden consultar y refrescar sin salir de la carpeta temporal.
async function prepareRepositories(directory) {
  const env = { ...process.env }
  // Ignorá destinos Git heredados para que los commits queden en los clones de prueba.
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
  env.GIT_AUTHOR_DATE = env.GIT_COMMITTER_DATE = '2026-05-01T12:00:00Z'
  const origins = join(directory, 'origenes')
  await mkdir(origins)
  for (const name of ['api', 'bff', 'web']) {
    const cwd = join(directory, 'repos', name)
    const git = (...args) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid',
      '-c', 'commit.gpgSign=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=.git/sin-hooks', ...args], {
      cwd, windowsHide: true, stdio: 'pipe', env
    })
    git('init', '-qb', 'qa')
    git('commit', '--allow-empty', '-qm', 'Base de prueba')
    git('add', '--', '.')
    git('commit', '-qm', 'QA-731 movimientos por período')
    const origin = join(origins, name + '.git')
    git('clone', '-q', '--bare', '.', origin)
    git('remote', 'add', 'origin', origin)
    git('fetch', '-q', 'origin')
  }
}

export async function prepare(id) {
  const { item, files, fingerprint } = await material(id)
  const directory = await mkdtemp(join(tmpdir(), 'nexo-benchmark-'))
  try {
    for (const { name, data } of files) {
      const path = join(directory, name)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, data)
    }
    if (delegationCase(id)) await prepareRepositories(directory)
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
  return { case: id, version: suite.version, fingerprint, directory, task: item.task, inputs: item.files }
}

export async function score(file) {
  const run = JSON.parse(await readFile(file, 'utf8'))
  const { item, fingerprint } = await material(run.case)
  const workflows = delegationCase(item.id) ? [item.id] : item.id.startsWith('memory-') ? ['legacy-memory', 'unified-memory'] : ['chat', 'nexo']
  if (run.fingerprint !== fingerprint || !workflows.includes(run.workflow) ||
      ![run.host, run.hostVersion, run.permissions, run.conditions].every(text))
    throw new Error('Revisá la huella del caso, el flujo y las condiciones de ejecución.')
  if (!Array.isArray(run.findings) || !Array.isArray(run.evidence) || !run.evidence.length ||
      !run.findings.every(f => text(f.id) && Number.isInteger(f.evidence) && f.evidence >= 0 && f.evidence < run.evidence.length))
    throw new Error('Vinculá cada hallazgo con su evidencia original.')
  for (const path of run.evidence) {
    if (!text(path) || !(await stat(resolve(dirname(file), path))).isFile()) throw new Error('Revisá las referencias a la evidencia.')
  }
  const found = new Set(run.findings.map(f => f.id))
  const expected = item.expected
  const hits = expected.filter(id => found.has(id))
  const falsePositives = [...found].filter(id => !expected.includes(id))
  const falseNegatives = expected.filter(id => !found.has(id))
  const start = Date.parse(run.started), end = Date.parse(run.finished)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || !Number.isInteger(run.corrections) || run.corrections < 0)
    throw new Error('Registrá tiempos y correcciones observados.')
  if (!Array.isArray(run.agents) || !run.agents.length) throw new Error('Identificá el principal y los subagentes que participaron.')
  for (const a of run.agents) {
    if (!text(a.role) || ![a.model, a.effort].every(v => v === null || text(v)) ||
        ![a.inputTokens, a.outputTokens].every(v => v === null || Number.isSafeInteger(v) && v >= 0))
      throw new Error('Usá valores observados o null para el modelo, esfuerzo y consumo de cada agente.')
  }
  if (delegationCase(item.id) && (run.agents[0].role !== 'principal' || run.agents.slice(1).some(a => a.role === 'principal') ||
      item.id === 'delegation-off' && run.agents.length !== 1))
    throw new Error('Registrá primero al principal y luego los subagentes efectivos del flujo auto.')
  if (run.quota != null && (!text(run.quota.unit) || !Number.isFinite(run.quota.value) || run.quota.value < 0))
    throw new Error('Indicá el valor y la unidad de cuota informados por el host.')
  let context
  if (run.cliVersion !== undefined && (!text(run.cliVersion) || !delegationCase(item.id) && !['nexo', 'unified-memory'].includes(run.workflow)))
    throw new Error('Indicá la versión del CLI que usaste con Nexo.')
  if (delegationCase(item.id) && run.context !== undefined) {
    context = run.context
    const fields = ['bytes', 'queries', 'repeatedReads', 'responseBytes']
    if (!context || typeof context !== 'object' || !Object.keys(context).length ||
        !Object.entries(context).every(([key, value]) => fields.includes(key) && Number.isSafeInteger(value) && value >= 0))
      throw new Error('Indicá solo las mediciones de contexto observadas, con cantidades enteras desde cero.')
  } else if (item.id.startsWith('memory-') || run.cliVersion !== undefined && !delegationCase(item.id)) {
    context = run.context
    if (!context || !['bytes', 'queries', 'repeatedReads'].every(k => Number.isSafeInteger(context[k]) && context[k] >= 0))
      throw new Error('Registrá los bytes UTF-8 entregados, las consultas y las lecturas repetidas observadas.')
    if (run.agents.some(a => !text(a.model) || !text(a.effort))) throw new Error('Identificá el modelo y el esfuerzo para comparar memoria bajo las mismas condiciones.')
  }
  return { case: item.id, fingerprint, workflow: run.workflow, host: run.host, hostVersion: run.hostVersion,
    ...(run.cliVersion !== undefined ? { cliVersion: run.cliVersion } : {}), context, permissions: run.permissions, conditions: run.conditions, agents: run.agents,
    quota: run.quota ?? null, seconds: (end - start) / 1000, corrections: run.corrections,
    evidence: run.evidence, hits, falsePositives, falseNegatives,
    precision: found.size ? hits.length / found.size : null, recall: hits.length / expected.length }
}

export async function compare(files) {
  if (files.length < 2) throw new Error('Indicá al menos dos ejecuciones.')
  const results = await Promise.all(files.map(score))
  const [first] = results
  const versions = new Map(results.map(r => [r.host, r.hostVersion]))
  if (results.some(r => r.fingerprint !== first.fingerprint || r.conditions !== first.conditions || r.permissions !== first.permissions ||
      r.hostVersion !== versions.get(r.host)))
    throw new Error('Compará el mismo caso, permisos, condiciones y versión de cada host.')
  if (delegationCase(first.case)) {
    if (new Set(results.map(r => r.case)).size !== 2 || results.some(r => r.host !== first.host || r.cliVersion !== first.cliVersion ||
        r.agents[0].model !== first.agents[0].model || r.agents[0].effort !== first.agents[0].effort))
      throw new Error('Compará off y auto con la misma versión de Nexo, host y perfil principal.')
    return results
  }
  const comparingCli = results.some(r => r.cliVersion !== undefined)
  if (first.case.startsWith('memory-') || comparingCli) {
    const profiles = run => JSON.stringify(run.agents.map(a => [a.role, a.model, a.effort]))
    if (results.some(r => r.host !== first.host || profiles(r) !== profiles(first)))
      throw new Error('Compará ambos flujos con el mismo host, modelo y esfuerzo.')
    if (comparingCli) {
      if (results.some(r => !r.cliVersion || r.workflow !== first.workflow) || new Set(results.map(r => r.cliVersion)).size < 2)
        throw new Error('Compará versiones distintas del CLI en el mismo flujo de Nexo.')
    } else if (new Set(results.map(r => r.workflow)).size !== 2)
      throw new Error('Compará los dos flujos de memoria.')
  }
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action, ...args] = process.argv.slice(2)
  try {
    let result
    if (action === 'list' && !args.length) result = suite.cases.map(({ id, task }) => ({ id, task }))
    else if (action === 'prepare' && args.length === 1) result = await prepare(args[0])
    else if (action === 'score' && args.length === 1) result = await score(args[0])
    else if (action === 'compare') result = await compare(args)
    else throw new Error('Usá list, prepare CASO, score ARCHIVO o compare ARCHIVO ARCHIVO.')
    console.log(JSON.stringify(result, null, 2))
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
