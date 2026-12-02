import { nextRevision, stageHistory } from './audit-stage.js'
import { auditDiscovery } from './context.js'
import { sanitized } from './environment.js'
import { recall, verifyKnowledge } from './learnings.js'
import { progress } from './progress.js'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathParts, statIfPresent } from './install.js'
import { readJira } from './jira.js'
import { digest, localFile } from './native.js'
import { applyPlan, type Files } from './install.js'
import { readProject } from './project.js'
import { markdownStory, remoteStory, readInput, storyFields, type Story } from './stories.js'

const base = '.nexo/stories/'
const contextFiles: Record<string, string[]> = {
  'functional-validation': ['casos', 'estado', 'reglas', 'evidencias'],
  'functional-audit': ['aclaraciones', 'reglas', 'cambios', 'casos'],
  'requirements-review': ['aclaraciones', 'reglas'],
  'test-design': ['aclaraciones', 'reglas', 'casos'],
  'test-automation': ['casos', 'cambios', 'reglas'],
  'automation-review': ['aclaraciones', 'casos', 'cambios', 'evidencias'],
  'regression-analysis': ['cambios', 'casos', 'evidencias'],
  'test-reporting': ['casos', 'estado', 'evidencias']
}
interface Revision { snapshot: string; functional?: string; affectedCriteria?: string[]; date: string; changed: string[] }
const hashPattern = /^[0-9a-f]{64}$/

const lookup = '.nexo/stories/keys.json'
async function storyKeys(root: string) {
  const raw = await localFile(root, lookup)
  const keys: Record<string, string> = raw ? JSON.parse(raw.toString()) : {}
  if (!raw && (await statIfPresent(join(root, base)))?.isDirectory()) {
    // Proyectos anteriores no tenían índice. Reconstruir solo sus identidades una vez.
    for (const key of await readdir(join(root, base))) {
      if (!hashPattern.test(key)) continue
      const history = await localFile(root, base + key + '/historial.json')
      const snapshot = history && JSON.parse(history.toString()).at(-1)?.snapshot
      if (!hashPattern.test(snapshot ?? '')) throw new Error('Revisá el historial de la historia ' + key)
      const data = await localFile(root, base + key + '/revisiones/' + snapshot + '.json')
      if (!data || digest(data) !== snapshot) throw new Error('Revisá la integridad del snapshot de ' + key)
      const id = JSON.parse(data.toString()).story.id
      if (typeof id === 'string') keys[key] = id
    }
  }
  return { keys, raw }
}

export async function saveSnapshot(root: string, identity: string[], story: Story, original: unknown, revision?: unknown) {
  const key = digest(JSON.stringify(identity))
  const dir = base + key + '/'
  const snapshotData = await sanitized(root, { story, revision, original })
  story = snapshotData.story
  const data = JSON.stringify({ identity, ...snapshotData }, null, 2) + '\n'
  const snapshot = digest(data)
  const path = dir + 'revisiones/' + snapshot + '.json'
  const index = dir + 'historial.json'
  const raw = await localFile(root, index)
  const history: Revision[] = raw ? JSON.parse(raw.toString()) : []
  const previous = history.at(-1)
  const existing = await localFile(root, path)
  if (existing && existing.toString() !== data) throw new Error('El snapshot local cambió. Revisá su integridad.')
  const files: Files = new Map(), originals: Files = new Map()
  const lookupState = await storyKeys(root)
  if (!lookupState.raw || lookupState.keys[key] !== story.id) {
    if (typeof story.id === 'string') lookupState.keys[key] = story.id
    else delete lookupState.keys[key]
    files.set(lookup, JSON.stringify(lookupState.keys) + '\n')
    if (lookupState.raw) originals.set(lookup, lookupState.raw)
  }
  const ignore = base + '.gitignore'
  const ignoreFile = await localFile(root, ignore)
  if (!ignoreFile?.toString().trimEnd().endsWith('\n*') && ignoreFile?.toString().trim() !== '*') {
    if (ignoreFile) originals.set(ignore, ignoreFile)
    files.set(ignore, (ignoreFile ? ignoreFile.toString() + '\n' : '') + '*\n')
  }
  if (previous?.snapshot === snapshot && existing) {
    await applyPlan(root, files, originals)
    return { key, path, changed: [] }
  }
  if (!existing) files.set(path, data)
  let changed: string[] = []
  let previousStory: Story | undefined
  if (previous) {
    if (!hashPattern.test(previous.snapshot)) throw new Error('Revisá el historial de la historia.')
    const old = await localFile(root, dir + 'revisiones/' + previous.snapshot + '.json')
    if (!old || digest(old) !== previous.snapshot) throw new Error('Falta la revisión original o cambió su contenido.')
    const prior = JSON.parse(old.toString()).story
    previousStory = prior
    changed = Object.keys({ ...prior, ...story }).filter(k =>
      JSON.stringify(prior[k]) !== JSON.stringify(story[k as keyof Story]))
    if (!changed.length) changed.push('fuente o revisión')
  } else {
    for (const note of new Set(Object.values(contextFiles).flat()))
      files.set(dir + note + '.md', '# ' + note + '\n\n')
  }
  const functionalChange = changed.some(k => ['title', 'description', 'criteria', 'comments'].includes(k))
  let functional = previous && !functionalChange ? previous.functional ?? previous.snapshot : snapshot
  if (functionalChange && history.some(item => (item.functional ?? item.snapshot) === functional))
    functional = digest(snapshot + ':' + history.length)
  if (previous && previousStory?.criterionIds && story.criterionIds && functionalChange) {
    // Solo los criterios dedicados sin otros cambios funcionales permiten conservar casos verificados.
    const otherChange = changed.some(k => ['title', 'description', 'comments'].includes(k))
    if (!otherChange) {
      const stable = previousStory.criterionIds.filter(id => story.criterionIds!.includes(id))
      const matrix = dir + 'validaciones.json'
      const old = await localFile(root, matrix)
      if (old) {
        const cases = JSON.parse(old.toString()) as { revision: string; criterion: string }[]
        const keep = cases.filter(c => c.revision === (previous.functional ?? previous.snapshot) && stable.includes(c.criterion))
        if (keep.length) {
          files.set(matrix, JSON.stringify([...cases, ...keep.map(c => ({ ...c, revision: functional }))], null, 2) + '\n')
          originals.set(matrix, old)
        }
      }
    }
  }
  const priorIds = previousStory?.criterionIds ?? []
  const nextIds = story.criterionIds ?? []
  const affectedCriteria = functionalChange ? [...new Set([...priorIds.filter(id => !nextIds.includes(id)), ...nextIds.filter(id => !priorIds.includes(id))])] : []
  history.push({ snapshot, functional, affectedCriteria, date: new Date().toISOString(), changed })
  files.set(index, JSON.stringify(history, null, 2) + '\n')
  if (raw) originals.set(index, raw)
  await applyPlan(root, files, originals)
  return { key, path, changed, ...(previous && functionalChange ? { pendiente: 'Revisá los casos y resultados asociados al snapshot anterior.' } : {}) }
}

export async function resolveKey(root: string, reference: string) {
  if (hashPattern.test(reference)) return reference
  if (!/^[A-Z][A-Z0-9_]*-[1-9]\d*$|^\d+$/.test(reference)) throw new Error('Revisá la identidad y la actividad.')
  const integrations = (await readProject(root))?.config.integrations
  if (reference.includes('-') && integrations?.jira) return digest(JSON.stringify(['jira', integrations.jira.instance, reference]))
  if (/^\d+$/.test(reference) && integrations?.azure) return digest(JSON.stringify(['azure', integrations.azure.organization, integrations.azure.project, reference]))
  const { keys, raw } = await storyKeys(root)
  if (!raw && Object.keys(keys).length) await applyPlan(root, new Map([[lookup, JSON.stringify(keys) + '\n']]))
  const found = Object.keys(keys).filter(key => keys[key] === reference)
  if (found.length !== 1) throw new Error(found.length ? 'Hay varias historias con esa clave. Elegí su origen o identidad.' : 'Primero recuperá la historia con la integración configurada.')
  return found[0]
}

export function storyTopics(story: Story, candidates: (string | undefined)[]) {
  const metadata = story.metadata
  const labels = Array.isArray(metadata?.labels) ? metadata.labels : []
  const components = Array.isArray(metadata?.components) ? metadata.components : []
  return [...new Set([story.id, ...components, ...candidates, ...labels].filter((t): t is string => typeof t === 'string'))]
}

export async function workContext(root: string, key: string, activity?: string, knowledge = Boolean(activity)) {
  const reference = key
  key = await resolveKey(root, key)
  if (!hashPattern.test(key) || activity && !Object.hasOwn(contextFiles, activity)) throw new Error('Revisá la identidad y la actividad.')
  const dir = base + key + '/'
  const history = await localFile(root, dir + 'historial.json')
  if (!history) throw new Error('No encontramos esa historia en este proyecto.')
  const latest: Revision = JSON.parse(history.toString()).at(-1)
  if (!latest || !hashPattern.test(latest.snapshot)) throw new Error('Revisá el historial de la historia.')
  const source = dir + 'revisiones/' + latest.snapshot + '.json'
  const data = await localFile(root, source)
  if (!data || digest(data) !== latest.snapshot) throw new Error('La revisión cambió. Contrastala con la fuente original.')
  const notes = activity ? contextFiles[activity] : ['estado']
  const references = [source, ...notes.map(note => dir + note + '.md')]
  const findings = dir + 'hallazgos.json'
  if ((!activity || ['functional-audit', 'test-design', 'functional-validation', 'test-reporting'].includes(activity)) && await localFile(root, findings)) references.push(findings)
  const results = dir + 'validaciones.json'
  const resultBytes = await localFile(root, results)
  if ((!activity || ['test-design', 'functional-audit', 'functional-validation', 'test-reporting', 'test-automation', 'automation-review', 'regression-analysis'].includes(activity)) && resultBytes) references.push(results)
  if (activity) references.push('.nexo/context/project.md', '.nexo/context/testing.md', '.nexo/local/capabilities.json')
  const functional = latest.functional ?? latest.snapshot
  const stageRecord = (await stageHistory(root,key)).stages[functional]
  const stage = stageRecord?.next ? 2 : 1
  const revision = stage === 2 ? nextRevision(functional) : functional
  const state = await progress(root, dir, revision)
  if (state.current.length || state.review.length) references.push(state.path)
  const cases = JSON.parse(resultBytes?.toString() ?? '[]') as { id: string; revision: string; attempts: { status: string }[] }[]
  const caseStates = cases.filter(c => c.revision === revision).map(c => ({ id: c.id, state: c.attempts.at(-1)?.status ?? 'pendiente' }))
  const story = JSON.parse(data.toString()).story
  if (reference !== key && story.id !== reference) throw new Error('El índice de historias difiere de la revisión. Revisá la identidad y el origen.')
  const targets = stageRecord?.next ?? stageRecord?.first ?? []
  const topics = storyTopics(story, targets.map(t => t.component))
  let antecedents: Awaited<ReturnType<typeof recall>> = []
  if (knowledge) {
    if (!activity || ['functional-audit', 'requirements-review', 'test-design', 'regression-analysis'].includes(activity)) antecedents = await recall(root, topics)
    else await verifyKnowledge(root)
  }
  const packetCases = activity && knowledge ? caseStates.slice(0, 16) : caseStates
  return { key, antecedents, affectedCriteria: latest.affectedCriteria ?? [], progress: activity ? { next: state.next, path: state.path } : state, caseStates: packetCases, ...(packetCases.length < caseStates.length ? { totalCases: caseStates.length } : {}), stage,
    stageRecord: activity && knowledge ? undefined : stageRecord, functional, revision, snapshot: latest.snapshot, changed: latest.changed, references }
}

export async function workCommand(args: string[], root = process.cwd()) {
  if (args[0] === 'resume' && args.length === 2 || args[0] === 'context' && args.length === 3) {
    const activity = args[2]
    const packet = await workContext(root, args[1], activity, true)
    const discovery = !activity || activity === 'functional-audit' ? await auditDiscovery(root, packet.key) : undefined
    return JSON.stringify({ ...packet, discovery }, null, 2)
  }
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args[0] === 'start' && args.length === 2) {
    const reference = args[1]
    const provider = /^\d+$/.test(reference) ? 'azure' : 'jira'
    if (!project.config.integrations?.[provider] && /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(reference) && await localFile(root, reference + '.md'))
      args = ['start', 'local', reference + '.md']
    else args = ['start', provider, reference]
  }
  const [action, provider, id] = args
  if (action === 'record' && args.length === 2) {
    const context = await workContext(root, provider)
    return JSON.stringify(await progress(root, base + context.key + '/', context.revision, await readInput()), null, 2)
  }
  const direct = provider === 'jira' && args.length === 4 && ['--acli', 'mcp-unavailable'].includes(args[3])
  if (action !== 'start' || args.length !== 3 && !direct) throw new Error('Usá nexo work start local|jira|azure <referencia>, resume <identidad> o context <identidad> <actividad>.')
  await verifyKnowledge(root)
  if (provider === 'local') {
    pathParts(id)
    if (!id.toLowerCase().endsWith('.md')) throw new Error('Elegí una historia Markdown (.md).')
    const file = await localFile(root, id)
    if (!file) throw new Error('No encontramos el archivo local.')
    const markdown = file.toString()
    const identity = [provider, id]
    const discovery = await auditDiscovery(root, digest(JSON.stringify(identity)))
    const snapshot = await saveSnapshot(root, identity, markdownStory(id, markdown), markdown)
    return JSON.stringify({ ...snapshot, discovery }, null, 2)
  }
  if (provider !== 'jira' && provider !== 'azure') throw new Error('Revisá el origen de la historia.')
  const scope = project.config.integrations?.[provider]
  if (!scope) throw new Error('La integración no está configurada en el proyecto.')
  const raw = direct || provider === 'jira' && scope.method === 'acli' ? readJira(scope, id, args[3] === 'mcp-unavailable' ? args[3] : undefined) : await readInput()
  const story = remoteStory(provider, raw)
  if (story.id !== id) throw new Error('La clave recibida difiere de la solicitada.')
  const identity = provider === 'jira' ? [provider, scope.instance, id] : [provider, scope.organization, scope.project, id]
  if (provider === 'jira' && (!story.url || new URL(story.url).origin !== scope.instance))
    throw new Error('No pudimos verificar el sitio de la historia.')
  if (provider === 'azure' && (raw.fields?.['System.TeamProject'] !== scope.project ||
    !story.url || new URL(story.url).hostname !== 'dev.azure.com' ||
    decodeURIComponent(new URL(story.url).pathname.split('/')[1]) !== scope.organization))
    throw new Error('No pudimos verificar el proyecto de Azure.')
  const original = storyFields(provider, raw)
  const discovery = await auditDiscovery(root, digest(JSON.stringify(identity)))
  const snapshot = await saveSnapshot(root, identity, story, original, raw.rev ?? raw.fields?.updated ?? raw.fields?.['System.ChangedDate'])
  return JSON.stringify({ ...snapshot, discovery }, null, 2)
}
