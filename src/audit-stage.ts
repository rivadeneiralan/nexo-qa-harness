import { applyPlan } from './install.js'
import { digest, localFile } from './local-files.js'
import { gitRead, verifyRepo } from './git-repo.js'
import { objectFields, loadInventory } from './repo-inventory.js'
import { readMap, associations, validationOrder } from './component-map.js'
import { freshness } from './fetch-refs.js'
import { readInput } from './json-input.js'

interface Target { repo: string; component?: string; ref: string; sha: string; changes?: string[]; deployed?: string }
interface Stage { first: Target[]; next?: Target[]; deployment?: string; authorizedAt?: string }
const filename = (key: string) => '.nexo/stories/' + key + '/stages.json'
// Lee las etapas guardadas para la identidad local de la historia.
export async function stageHistory(root: string, key: string) {
  const path = filename(key), raw = await localFile(root, path)
  const stages: Record<string, Stage> = JSON.parse(raw?.toString() ?? '{}')
  return { path, raw, stages }
}
export const nextRevision = (revision: string) => digest(revision + '/stage/2')
// Conserva las referencias observadas en la primera etapa hasta que el QA autorice avanzar.
export async function recordFirst(root: string, key: string, revision: string, targets: Target[]) {
  if (!targets.length) return
  const { path, raw, stages } = await stageHistory(root, key)
  const stage = stages[revision] ?? { first: [] }
  if (stage.next) return
  const merged = new Map(stage.first.map(t => [t.repo, t]))
  for (const target of targets) merged.set(target.repo, target)
  const first = [...merged.values()]
  if (JSON.stringify(first) === JSON.stringify(stage.first)) return
  stages[revision] = { first }
  await applyPlan(root, new Map([[path, JSON.stringify(stages, null, 2) + '\n']]), raw ? new Map([[path, raw]]) : undefined)
}
// Vincula el avance de etapa con una propuesta confirmada y un despliegue observado.
export async function advance(root: string, key: string, revision: string, args: string[], proposal?: unknown) {
  if (!(args.length === 0 || args.length === 2 && args[0] === '--apply')) throw new Error('Usá advance [--apply CONFIRMACIÓN] con el despliegue observado por stdin.')
  const { path, raw, stages } = await stageHistory(root, key)
  const stage = stages[revision]
  if (!stage?.first.length || stage.next) throw new Error('Revisá la primera etapa vigente de la historia.')
  const input = proposal ?? await readInput()
  objectFields(input, ['deployment', 'targets'])
  if (typeof input.deployment !== 'string' || !/^[\w.-]{1,100}$/.test(input.deployment) || !Array.isArray(input.targets) || input.targets.length !== stage.first.length)
    throw new Error('Indicá una fuente de despliegue verificada y el SHA desplegado por componente.')
  const inventory = await loadInventory(root)
  if (!inventory) throw new Error('Completá el inventario para avanzar de etapa.')
  const current = await readMap(root), links = associations(current.map, inventory.clones, current.bindings)
  const next: Target[] = []
  for (const first of stage.first) {
    const clone = inventory.clones.find(c => c.id === first.repo && !c.excluded && !c.absent)
    if (!clone) throw new Error('Falta un componente de la primera etapa.')
    await verifyRepo(clone)
    const comp = links.find(l => l.repo === clone.id)?.component
    const [initial, ref] = validationOrder(clone, current.map, current.map.components.find(c => c.id === comp))
    if (initial !== first.ref || !ref) throw new Error('Falta confirmar una segunda etapa compatible para ' + clone.id)
    const proof = input.targets.find(t => t && t.repo === clone.id)
    objectFields(proof, ['repo', 'deployed', 'change'])
    const shaPattern = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
    if (typeof proof.change !== 'string' || !shaPattern.test(proof.change) || typeof proof.deployed !== 'string' || !shaPattern.test(proof.deployed))
      throw new Error('Verificá los commits efectivos y el SHA desplegado.')
    const sync = await freshness(root, clone, ref)
    if (sync.status !== 'fetch verificado') throw new Error('Verificá el fetch y el despliegue de la siguiente etapa.')
    gitRead(clone.path, ['merge-base', '--is-ancestor', proof.change, first.sha])
    gitRead(clone.path, ['merge-base', '--is-ancestor', proof.deployed, sync.sha])
    for (const change of new Set([proof.change, ...first.changes ?? []])) gitRead(clone.path, ['merge-base', '--is-ancestor', change, proof.deployed])
    next.push({ component: comp, repo: clone.id, ref, sha: sync.sha, deployed: proof.deployed, changes: [...new Set([proof.change, ...first.changes ?? []])] })
  }
  const confirmation = digest(JSON.stringify([root, key, revision, stage, input, next]))
  if (!args.length) return JSON.stringify({ stage: 2, next, deployment: input.deployment, confirmation })
  if (args[1] !== confirmation) throw new Error('Cambió la etapa. Volvé a confirmar la autorización.')
  stages[revision] = { ...stage, next, deployment: input.deployment, authorizedAt: new Date().toISOString() }
  const files = new Map([[path, JSON.stringify(stages, null, 2) + '\n']])
  const originals = new Map([[path, raw!]])
  // La nueva etapa requiere revisar las reglas contra sus propias observaciones.
  const historyPath = '.nexo/stories/' + key + '/historial.json', historyRaw = await localFile(root, historyPath)
  if (historyRaw) {
    const history = JSON.parse(historyRaw.toString())
    const latest = history.at(-1)
    if ((latest?.functional ?? latest?.snapshot) === revision && latest.functional_rules_reviewed === true) {
      latest.functional_rules_reviewed = false
      files.set(historyPath, JSON.stringify(history, null, 2) + '\n')
      originals.set(historyPath, historyRaw)
    }
  }
  const casesPath = '.nexo/stories/' + key + '/validaciones.json', casesRaw = await localFile(root, casesPath)
  if (casesRaw) {
    const cases = JSON.parse(casesRaw.toString()) as { revision: string; attempts: unknown[]; access?: unknown; history?: unknown }[]
    const designs = cases.filter(c => c.revision === revision).map(({ access, history, ...c }) => ({ ...c, revision: nextRevision(revision), attempts: [], selected: false }))
    files.set(casesPath, JSON.stringify([...cases, ...designs], null, 2) + '\n'); originals.set(casesPath, casesRaw)
  }
  await applyPlan(root, files, originals)
  return JSON.stringify({ stage: 2, next, revision: nextRevision(revision) })
}
