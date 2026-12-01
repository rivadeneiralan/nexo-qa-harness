import { applyPlan } from './install.js'
import { digest, localFile } from './native.js'
import { sanitizeLocal } from './environment.js'
import { readInput } from './stories.js'
import { readProject } from './project.js'

const path = '.nexo/context/reglas.json'
interface Fact { id: string; topic: string; text: string; source: string; fingerprint: string }
function validTopic(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\d][\p{L}\d ._-]{0,79}$/u.test(value)
}
async function sourceHash(root: string, source: string) {
  if (!source || /(?:^|\/)(?:\.|secrets?|credentials?|node_modules)|^(?:[A-Z]:|\/)|[\\?#]/i.test(source.replace(/^\.nexo\/context\//, 'context/')) ||
    !/\.(?:md|txt|[cm]?[jt]sx?|py|yaml|yml|json)$/i.test(source) || source === path) throw new Error('Indicá una referencia local compartible del proyecto.')
  const raw = await localFile(root, source)
  return raw && digest(raw)
}
export async function learn(root: string, input: Record<string, unknown>) {
  const { id, topic, text, source } = input
  if (input.confirmed !== true || input.shareable !== true || !validTopic(id) || !validTopic(topic) ||
    typeof text !== 'string' || !text.trim() || text.length > 500 || typeof source !== 'string' ||
    /(?:password|secret|token|contraseña|api[_-]?key)\s*[:=]|[\w.+-]+@[\w.-]+\.[a-z]+|:\/\//i.test(text) ||
    await sanitizeLocal(root, text) !== text)
    throw new Error('Confirmá un hecho compartible, su tema, origen local y alcance sin datos privados.')
  const fingerprint = await sourceHash(root, source)
  if (!fingerprint) throw new Error('No encontramos la fuente local del aprendizaje.')
  const raw = await localFile(root, path)
  const facts: Fact[] = raw ? JSON.parse(raw.toString()) : []
  const fact = { id, topic, text, source, fingerprint }
  const index = facts.findIndex(f => f.id === id)
  if (index < 0) facts.push(fact)
  else facts[index] = fact
  await applyPlan(root, new Map([[path, JSON.stringify(facts, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
  return { id, topic, source }
}

export async function recall(root: string, topics: string[]) {
  const raw = await localFile(root, path)
  if (!raw) return []
  const facts: Fact[] = JSON.parse(raw.toString())
  const selected = facts.filter(f => topics.some(t => t.toLowerCase() === f.topic.toLowerCase())).slice(-8)
  return Promise.all(selected.map(async f => ({
    topic: f.topic, text: f.text, source: f.source, scope: 'proyecto actual',
    status: await sourceHash(root, f.source) === f.fingerprint ? 'fuente vigente; contrastá con la historia' : 'fuente modificada o ausente; revisá la discrepancia'
  })))
}
export async function learningCommand(args: string[], root = process.cwd()) {
  if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args.join(' ') === 'confirm') return JSON.stringify(await learn(root, await readInput()), null, 2)
  if (args[0] === 'recall' && args.length > 1 && args.slice(1).every(validTopic)) return JSON.stringify(await recall(root, args.slice(1)), null, 2)
  throw new Error('Usá nexo learning confirm o nexo learning recall TEMA.')
}
