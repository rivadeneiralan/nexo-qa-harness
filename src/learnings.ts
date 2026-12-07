import { tmpdir } from 'node:os'
import { isDeepStrictEqual } from 'node:util'
import { join } from 'node:path'
import { withProjectLock, statIfPresent } from './install.js'
import { digest, localFile } from './local-files.js'
import { localRedactor } from './environment.js'
import { readInput } from './json-input.js'
import { readProject } from './project.js'
import { writePrivate } from './private.js'
import { release, withEngram } from './engram-mcp.js'
import { memoryPlan } from './memory-plan.js'
import { findRule, relatedRules, saveRule, validTopic, type Fact } from './engram-rules.js'

const path = '.nexo/context/reglas.json'
const receipt = '.nexo/local/knowledge-migration.json'
async function sourceHash(root: string, source: string) {
  if (!source || source.length > 240 || /(?:^|\/)(?:\.|secrets?|credentials?|node_modules)|^(?:[A-Z]:|\/)|[\\?#]/i.test(source.replace(/^\.nexo\/(context\/|stories\/[a-f0-9]{64}\/)/, 'fuente/')) ||
    !/\.(?:md|txt|[cm]?[jt]sx?|py|yaml|yml|json)$/i.test(source) || source === path) throw new Error('Indicá una referencia local compartible del proyecto.')
  const raw = await localFile(root, source)
  return raw && digest(raw)
}

async function projectScope(root: string) {
  const config = (await readProject(root))?.config
  if (!config?.memory?.project) throw new Error('Falta conectar la memoria de este proyecto. Ejecutá nexo memory enable y retomá la historia.')
  const plan = await memoryPlan(root, config.assistants, config.memory, false, release)
  if (plan.files.size) throw new Error('Los registros de Engram cambiaron. Revisalos con nexo memory enable.')
  return plan.memory.project
}

async function checkedFact(root: string, input: Record<string, unknown>, migration = false, clean?: (value: string) => string) {
  const { id, topic, text, source } = input
  const redact = clean ?? await localRedactor(root)
  if (!validTopic(id) || !validTopic(topic) || typeof text !== 'string' || !text.trim() || text.length > 500 ||
      typeof source !== 'string' || [id, topic, text, source].some(v => redact(v) !== v ||
        /(?:password|secret|token|contraseña|api[_-]?key)\s*[:=]|[\w.+-]+@[\w.-]+\.[a-z]+|:\/\//i.test(v)))
    throw new Error('Revisá el tema, la fuente y el texto. Omití secretos y datos privados.')
  const current = await sourceHash(root, source)
  const fingerprint = migration ? input.fingerprint : current
  if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)) throw new Error('Falta la fuente local o su huella original.')
  return { fact: { id, topic, text, source, fingerprint }, current }
}

// Detecta si la conexión vigente todavía necesita importar las reglas locales.
export async function migrationPending(root: string, project: string) {
  const record = await localFile(root, receipt)
  if (record) {
    if (JSON.parse(record.toString()).project !== project) throw new Error('La migración pertenece a otro proyecto. Revisá su identidad.')
    return false
  }
  return Boolean(await statIfPresent(join(root, path)))
}

// Verifica las reglas originales y deja constancia solo después de migrarlas.
export async function migrateKnowledge(root: string) {
  const project = await projectScope(root)
  if (!await migrationPending(root, project)) return
  return withProjectLock(tmpdir(), async () => {
    if (!await migrationPending(root, project)) return
    const original = await localFile(root, path)
    if (!original) throw new Error('No encontramos la fuente de la migración.')
    let rows: unknown
    try { rows = JSON.parse(original.toString()) } catch { throw new Error('Revisá el JSON del respaldo de reglas. La migración quedó pendiente.') }
    if (!Array.isArray(rows)) throw new Error('Revisá el formato de reglas.json.')
    const facts: Fact[] = []
    const ids = new Set<string>()
    const redact = await localRedactor(root)
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Revisá los hechos del respaldo de reglas.')
      const { fact } = await checkedFact(root, row, true, redact)
      if (ids.has(fact.id)) throw new Error('Hay IDs de regla duplicados en el archivo original.')
      ids.add(fact.id)
      facts.push(fact)
    }
    await withEngram(root, project, async call => {
      const missing = []
      for (const fact of facts) {
        const existing = await findRule(call, project, fact.id)
        if (!existing) missing.push(fact)
        else if (!isDeepStrictEqual(existing.rule, { ...fact, project, version: 1, state: 'active' }))
          throw new Error('La regla ' + fact.id + ' ya existe en Engram con otro contenido. Revisá ambas fuentes.')
      }
      for (const fact of missing) await saveRule(call, project, fact, 'active')
    })
    if (!(await localFile(root, path))?.equals(original)) throw new Error('La fuente cambió durante la migración. Revisala y reintentá.')
    await writePrivate(root, 'knowledge-migration', { project, count: facts.length, sha256: digest(original) }, null)
    return facts.length
  }, 'knowledge-' + digest(project))
}

async function ready(root: string) {
  const project = await projectScope(root)
  if (await migrationPending(root, project)) throw new Error('Ejecutá nexo learning migrate para verificar las reglas anteriores y retomar la auditoría.')
  return project
}

// Comprueba que el ámbito de memoria esté listo para usar en esta historia.
export async function verifyKnowledge(root: string) {
  const project = await ready(root)
  await withEngram(root, project, async () => {})
}

// Registra una versión aprobada por el QA con referencia a su fuente local.
export async function learn(root: string, input: Record<string, unknown>, retire = false) {
  if (input.confirmed !== true || input.shareable !== true) throw new Error('Confirmá con el QA el cambio y que la regla es compartible.')
  const { fact } = await checkedFact(root, input)
  const project = await ready(root)
  return withProjectLock(tmpdir(), () => withEngram(root, project, async call => {
    const prior = await findRule(call, project, fact.id)
    const state = retire ? 'retired' : 'active'
    if (retire && !prior) throw new Error('No encontramos la regla que querés retirar.')
    if (prior && !isDeepStrictEqual(prior.rule, { ...fact, project, version: prior.rule.version, state }) &&
        input.version !== prior.rule.version) throw new Error('Revisá la versión vigente con el QA antes de cambiar la regla.')
    const rule = await saveRule(call, project, fact, state, prior)
    return { id: rule.id, topic: rule.topic, source: rule.source, version: rule.version, state }
  }), 'knowledge-' + digest(project))
}

// Recupera antecedentes por tema e indica si su fuente sigue vigente.
export async function recall(root: string, topics: string[]) {
  const project = await ready(root)
  const rules = await withEngram(root, project, call => relatedRules(call, project, topics.slice(0, 12)))
  if (!rules.length) return []
  const redact = await localRedactor(root)
  return Promise.all(rules.map(async rule => {
    const { current } = await checkedFact(root, rule as unknown as Record<string, unknown>, true, redact)
    return { id: rule.id, topic: rule.topic, text: rule.text, source: rule.source, version: rule.version, scope: project,
      status: current === rule.fingerprint ? 'fuente vigente; contrastá con la historia' : 'fuente modificada o ausente; revisá la discrepancia' }
  }))
}

// Delimita la consulta o modificación de reglas según la acción pedida.
export async function learningCommand(args: string[], root = process.cwd()) {
  if (args[0] === 'show' && args.length === 2 && validTopic(args[1])) {
    const project = await ready(root)
    const found = await withEngram(root, project, call => findRule(call, project, args[1]))
    if (!found) throw new Error('No encontramos esa regla en el proyecto.')
    await checkedFact(root, found.rule as unknown as Record<string, unknown>, true)
    return JSON.stringify(found, null, 2)
  }
  if (args.join(' ') === 'migrate') {
    const count = await migrateKnowledge(root)
    return count === undefined ? 'La memoria está al día.' : 'Reglas verificadas en Engram: ' + count
  }
  if (args.length === 1 && ['confirm', 'retire'].includes(args[0])) return JSON.stringify(await learn(root, await readInput(), args[0] === 'retire'), null, 2)
  if (args[0] === 'recall' && args.length > 1 && args.length <= 13 && args.slice(1).every(validTopic)) return JSON.stringify(await recall(root, args.slice(1)), null, 2)
  throw new Error('Usá nexo learning confirm, retire, migrate o recall TEMA.')
}
