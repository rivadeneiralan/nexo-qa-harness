import { outputRule } from './delegation-packet.js'
import { projectActivities } from './activities.js'
import { readAuditScope } from './audit.js'
import { recall, verifyKnowledge } from './learnings.js'
import { isOpen } from './progress.js'
import { readWorkContext, storyTopics } from './work.js'
export { agentFile } from './agent-file.js'

export async function delegation(args: string[], root = process.cwd()) {
  const [id, key, flag, ...requested] = args
  if (!id || key?.startsWith('--') || flag !== undefined && (flag !== '--repo' || !requested.length || requested.some(r => !r || r.startsWith('--'))))
    throw new Error('Usá nexo delegate ACTIVIDAD [IDENTIDAD [--repo ID ...]].')
  const [activity] = (await projectActivities(id, root)).activities
  if (!activity.skill) throw new Error('Esta actividad se ejecuta directamente con la herramienta.')
  const agent = { agent: 'nexo-' + id, activity: activity.name, recommended: 'recommended' in activity ? activity.recommended : undefined,
    restrictions: 'Usá solo las referencias pertinentes y respetá los permisos vigentes. ' + outputRule }
  if (id === 'project-discovery') {
    if (key) throw new Error('El relevamiento utiliza el contexto del proyecto.')
    return JSON.stringify({ ...agent, references: ['.nexo/context/project.md', '.nexo/context/testing.md'] })
  }
  if (!key) throw new Error('Indicá la identidad que obtuviste con nexo work start.')
  const { story, packet, state, currentCases } = await readWorkContext(root, key, id, { knowledge: false, repairIndex: false })
  const withKnowledge = ['functional-audit', 'requirements-review', 'test-design', 'regression-analysis', 'finding-review'].includes(id)
  const stageTargets = packet.stageRecord?.next ?? packet.stageRecord?.first ?? []
  const topics = requested.length ? storyTopics(story, [], false) : storyTopics(story, stageTargets.map(target => target.component))
  const antecedents = withKnowledge ? await recall(root, topics) : []
  if (!withKnowledge) await verifyKnowledge(root)
  const usesCases = packet.references.some(path => path.endsWith('/validaciones.json'))
  let selectedCases: string[] | undefined
  if (id === 'test-automation' && usesCases) {
    selectedCases = currentCases.filter(s => s.selected).map(s => s.id)
    if (!selectedCases.length) throw new Error('Elegí los casos que querés automatizar con nexo validate IDENTIDAD select.')
  }
  const shared = { ...agent, key: packet.key, storyId: story.id, revision: packet.revision, snapshot: packet.snapshot, stage: packet.stage,
    criteria: story.criteria, criterionIds: story.criterionIds, storyView: 'nexo work story ' + packet.key, references: packet.references,
    antecedents, selectedCases }
  if (!requested.length) return JSON.stringify({ ...packet, stageRecord: undefined, caseStates: usesCases ? packet.caseStates : [], ...shared })

  const { scope, dependencies, coverage, pending, pendingRepositories } = await readAuditScope(root, story, packet)
  const packets = [], blocked = []
  const sharedTopics = new Set(topics)
  for (const repo of new Set(requested)) {
    const row = scope.find(item => item.repo === repo)
    if (!row || row.limitation || !row.freshness || !row.ref) {
      const reason = row?.limitation ?? coverage.limitations.find(item => item.repo === repo)?.detail ?? 'El repositorio está fuera del alcance de la auditoría.'
      if (requested.length === 1) throw new Error(reason)
      blocked.push({ repo, reason })
      continue
    }
    const relations = dependencies.filter(link => row.component === link.from || row.component === link.to)
    const neighbors = relations.map(link => link.from === row.component ? link.to : link.from)
    const reason = row.association === 'directa' ? 'evidencia directa' : row.association === 'hipótesis' ? 'etiqueta de la historia' :
      'relacionado con ' + [...new Set(neighbors)].join(', ')
    const repoTopics = [row.component, ...row.matchedKeys].filter((topic): topic is string => !!topic && !sharedTopics.has(topic))
    const localRules = withKnowledge && repoTopics.length ? await recall(root, repoTopics) : []
    const open = state.current.filter(event => isOpen(event) && (event.id === 'git-' + repo || event.source === repo || event.source === row.component))
    packets.push({ repo: { id: repo, path: row.path, component: row.component, reason, ref: row.ref, sha: row.freshness.sha,
      freshness: row.freshness.status, deployed: row.deployed, changes: row.integrated, authorizedChanges: row.authorizedChanges,
      branches: row.candidates, commits: row.commits, matchedKeys: row.matchedKeys, commitKeys: row.commitKeys, references: row.references,
      labels: row.labels, relations, review: row.review }, progress: { path: state.path, open, view: 'nexo work progress ' + packet.key + ' --open' },
      ...(localRules.length && { repositoryAntecedents: localRules.filter(rule => !antecedents.some(a => a.id === rule.id)) }) })
  }
  if (requested.length === 1) return JSON.stringify({ ...shared, ...packets[0] })
  return JSON.stringify({ shared, packets, blocked, coverage, pending, pendingRepositories, subtaskChange: packet.subtaskChange })
}
