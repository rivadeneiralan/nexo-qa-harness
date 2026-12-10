import { isRecord, readMutation, type MutationInput } from './json-input.js'
import { nextRevision, stageHistory } from './audit-stage.js'
import { auditDiscovery } from './context.js'
import { sanitized } from './environment.js'
import { recall, verifyKnowledge } from './learnings.js'
import { isOpen, progress, progressUpdate } from './progress.js'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathParts, statIfPresent } from './install.js'
import { readProjectJira } from './jira-auth.js'
import { methodOf } from './jira.js'
import { digest, localFile } from './local-files.js'
import { applyPlan, type Files } from './install.js'
import { readProject } from './project.js'
import { directSubtasks, markdownStory, remoteStory, readInput, storyFields, type Story } from './stories.js'

const base = '.nexo/stories/'
const contextFiles: Record<string, string[]> = {
  'functional-validation': ['casos', 'estado', 'reglas', 'evidencias'],
  'functional-audit': ['aclaraciones', 'reglas', 'cambios', 'casos'],
  'requirements-review': ['aclaraciones', 'reglas'],
  'test-design': ['aclaraciones', 'reglas', 'casos'],
  'test-automation': ['casos', 'cambios', 'reglas'],
  'finding-review': ['aclaraciones', 'casos', 'cambios', 'evidencias'],
  'automation-review': ['aclaraciones', 'casos', 'cambios', 'evidencias'],
  'regression-analysis': ['cambios', 'casos', 'evidencias'],
  'test-reporting': ['casos', 'estado', 'evidencias']
}
interface SubtaskChange { added: string[]; removed: string[] }
interface Revision { snapshot: string; subtaskChange?: SubtaskChange; functional?: string; affectedCriteria?: string[]; date: string; changed: string[]; functional_rules_reviewed?: boolean }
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

// Incluye el índice por clave y la exclusión Git en la misma escritura que la revisión.
async function planStoryIndex(root: string, key: string, story: Story, files: Files, originals: Files) {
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
}

// Guarda la revisión, el índice y los cambios de criterios en una misma operación.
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
  await planStoryIndex(root, key, story, files, originals)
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
  let subtaskChange = functionalChange ? undefined : previous?.subtaskChange
  if (previousStory && story.origin === 'jira') {
    const prior = directSubtasks(previousStory), current = directSubtasks(story)
    const added = [...current.keys].filter(key => !prior.keys.has(key))
    const removed = current.complete ? [...prior.keys].filter(key => !current.keys.has(key)) : []
    if (added.length || removed.length) subtaskChange = { added, removed }
  }
  const functional_rules_reviewed = !previous || functionalChange ? false : previous.functional_rules_reviewed
  history.push({ snapshot, functional, affectedCriteria, subtaskChange, date: new Date().toISOString(), changed, functional_rules_reviewed })
  files.set(index, JSON.stringify(history, null, 2) + '\n')
  if (raw) originals.set(index, raw)
  await applyPlan(root, files, originals)
  return { key, path, changed, ...(subtaskChange && { subtaskChange }), ...(previous && functionalChange ? { pendiente: 'Revisá los casos y resultados asociados al snapshot anterior.' } : {}) }
}

// Desambigua la clave por origen y admite proyectos anteriores al índice local.
export async function resolveKey(root: string, reference: string, repairIndex = true) {
  if (hashPattern.test(reference)) return reference
  if (!/^[A-Z][A-Z0-9_]*-[1-9]\d*$|^\d+$/.test(reference)) throw new Error('Revisá la identidad y la actividad.')
  const integrations = (await readProject(root))?.config.integrations
  if (reference.includes('-') && integrations?.jira?.instance) return digest(JSON.stringify(['jira', integrations.jira.instance, reference]))
  if (/^\d+$/.test(reference) && integrations?.azure) return digest(JSON.stringify(['azure', integrations.azure.organization, integrations.azure.project, reference]))
  const { keys, raw } = await storyKeys(root)
  if (repairIndex && !raw && Object.keys(keys).length) await applyPlan(root, new Map([[lookup, JSON.stringify(keys) + '\n']]))
  const found = Object.keys(keys).filter(key => keys[key] === reference)
  if (found.length !== 1) throw new Error(found.length ? 'Hay varias historias con esa clave. Elegí su origen o identidad.' : 'Primero recuperá la historia con la integración configurada.')
  return found[0]
}

// Acota la búsqueda de antecedentes a la historia y sus componentes.
export function storyTopics(story: Story, candidates: (string | undefined)[], includeStoryComponents = true) {
  const metadata = story.metadata
  const labels = Array.isArray(metadata?.labels) ? metadata.labels : []
  const components = includeStoryComponents && Array.isArray(metadata?.components) ? metadata.components : []
  return [...new Set([story.id, ...components, ...candidates, ...labels].filter((t): t is string => typeof t === 'string'))]
}

// Verifica la huella antes de usar la última revisión como fuente de contexto.
export async function latestStory(root: string, dir: string) {
  const history = await localFile(root, dir + 'historial.json')
  if (!history) throw new Error('No encontramos esa historia en este proyecto.')
  const latest: Revision = JSON.parse(history.toString()).at(-1)
  if (!latest || !hashPattern.test(latest.snapshot)) throw new Error('Revisá el historial de la historia.')
  const source = dir + 'revisiones/' + latest.snapshot + '.json'
  const data = await localFile(root, source)
  if (!data || digest(data) !== latest.snapshot) throw new Error('La revisión cambió. Contrastala con la fuente original.')
  return { latest, source, data, story: JSON.parse(data.toString()).story as Story }
}

// Prepara las referencias de la actividad para la revisión y la etapa vigentes.
export async function readWorkContext(root: string, key: string, activity?: string, { knowledge = Boolean(activity), repairIndex = true } = {}) {
  const reference = key
  key = await resolveKey(root, key, repairIndex)
  if (!hashPattern.test(key) || activity && !Object.hasOwn(contextFiles, activity)) throw new Error('Revisá la identidad y la actividad.')
  const dir = base + key + '/'
  const { latest, source, story } = await latestStory(root, dir)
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
  const cases = JSON.parse(resultBytes?.toString() ?? '[]') as { id: string; revision: string; selected?: boolean; attempts: { status: string }[] }[]
  const currentCases = cases.filter(c => c.revision === revision)
  const caseStates = currentCases.map(c => ({ id: c.id, state: c.attempts.at(-1)?.status ?? 'pendiente' }))
  if (reference !== key && story.id !== reference) throw new Error('El índice de historias difiere de la revisión. Revisá la identidad y el origen.')
  const targets = stageRecord?.next ?? stageRecord?.first ?? []
  const topics = storyTopics(story, targets.map(t => t.component))
  let antecedents: Awaited<ReturnType<typeof recall>> = []
  if (knowledge) {
    if (!activity || ['functional-audit', 'requirements-review', 'test-design', 'regression-analysis'].includes(activity)) antecedents = await recall(root, topics)
    else await verifyKnowledge(root)
  }
  const packetCases = activity && knowledge ? caseStates.slice(0, 16) : caseStates
  const packet = { key, antecedents, functional_rules_reviewed: latest.functional_rules_reviewed, ...(latest.subtaskChange && { subtaskChange: latest.subtaskChange }), affectedCriteria: latest.affectedCriteria ?? [], progress: activity ? { next: state.next, path: state.path } : state, caseStates: packetCases, ...(packetCases.length < caseStates.length ? { totalCases: caseStates.length } : {}), stage,
    stageRecord: activity && knowledge ? undefined : stageRecord, functional, revision, snapshot: latest.snapshot, changed: latest.changed, references }
  return { story, packet, state, currentCases }
}

export async function workContext(root: string, key: string, activity?: string, knowledge = Boolean(activity)) {
  return (await readWorkContext(root, key, activity, { knowledge })).packet
}

export function rulesReminder(reference: string, label = reference) {
  return 'Reglas funcionales pendientes - ' + label + '\n\nLa auditoría de ' + label +
    ' tiene pendiente la revisión de sus reglas funcionales. Para completarla, podés retomar esa historia y utilizar el siguiente prompt:\n\n' +
    'Nexo, lista las reglas funcionales de ' + reference + ' para revisar cuales debemos incorporar, actualizar o retirar de Engram.\n\n' +
    'Podés continuar con la auditoría actual y completar esa revisión más adelante.'
}

export async function storyReference(root: string, key: string, id?: string) {
  return id && await resolveKey(root, id, false).catch(() => undefined) === key ? id : key
}

// Sin un cierre explícito, solo todos los casos PASS sin trabajo abierto permiten inferir el cierre.
async function completedAudit(root: string, directory: string, revision: string) {
  const { current } = await progress(root, directory, revision)
  const audit = current.find(e => e.id === 'functional-audit' && e.kind === 'actividad')
  if (audit) return audit.state === 'completa'
  if (current.some(isOpen)) return false
  const cases: { revision: string; attempts: { status: string }[] }[] =
    JSON.parse((await localFile(root, directory + 'validaciones.json'))?.toString() ?? '[]')
  const active = cases.filter(c => c.revision === revision)
  if (!active.length || !active.every(c => c.attempts.at(-1)?.status === 'PASS')) return false
  const findings: { revision: string; kind: string }[] =
    JSON.parse((await localFile(root, directory + 'hallazgos.json'))?.toString() ?? '[]')
  return !findings.some(f => f.revision === revision && f.kind !== 'criterio')
}

// Solo se recuerdan auditorías finalizadas de revisiones creadas con esta mejora.
async function pendingRules(root: string, currentKey: string) {
  if (!(await statIfPresent(join(root, base)))?.isDirectory()) return []
  const reminders: string[] = []
  for (const key of await readdir(join(root, base))) {
    if (key === currentKey || !hashPattern.test(key)) continue
    try {
      const dir = base + key + '/'
      const raw = await localFile(root, dir + 'historial.json')
      const latest: Revision | undefined = raw && JSON.parse(raw.toString()).at(-1)
      if (latest?.functional_rules_reviewed !== false) continue
      const functional = latest.functional ?? latest.snapshot
      const stage = (await stageHistory(root, key)).stages[functional]
      const revision = stage?.next ? nextRevision(functional) : functional
      if (!await completedAudit(root, dir, revision)) continue
      const { story } = await latestStory(root, dir)
      reminders.push(rulesReminder(await storyReference(root, key, story.id), story.id ?? key))
    } catch {
      // Un historial anterior ilegible no debe interrumpir la auditoría nueva.
      reminders.push('No pudimos comprobar las reglas pendientes de ' + key + '. Revisá su historial local cuando puedas.')
    }
  }
  return reminders
}

// La confirmación es explícita y se guarda junto con el avance, no con una propuesta individual.
export async function recordWork(root: string, key: string, input: MutationInput) {
  const { packet, state, story } = await readWorkContext(root, key)
  const directory = base + packet.key + '/'
  const files: Files = new Map(), originals: Files = new Map()
  const rows = Array.isArray(input) ? input : [input]
  if (rows.some(row => Object.hasOwn(row, 'functional_rules_reviewed'))) {
    if (Array.isArray(input) || input.functional_rules_reviewed !== true || input.id !== 'functional-rules-review' ||
        input.kind !== 'aprendizaje' || input.state !== 'aprobada' || input.confirmed !== true ||
        state.current.some(e => e.kind === 'aprendizaje' && e.id !== 'functional-rules-review' &&
          ['propuesta', 'corregida', 'postergada'].includes(e.state)))
      throw new Error('Confirmá con el QA la revisión completa y guardá todos los cambios aprobados en Engram antes de cerrarla.')
    const path = directory + 'historial.json'
    const raw = (await localFile(root, path))!
    const history: Revision[] = JSON.parse(raw.toString())
    const latest = history.at(-1)!
    if (latest.snapshot !== packet.snapshot) throw new Error('Cambió la revisión. Retomá la historia.')
    latest.functional_rules_reviewed = true
    files.set(path, JSON.stringify(history, null, 2) + '\n')
    originals.set(path, raw)
  }
  const result = await progressUpdate(root, directory, packet.revision, input, files, originals)
  const completed = result.saved.some(e => e.id === 'functional-audit' && e.kind === 'actividad' && e.state === 'completa') &&
    result.state.current.some(e => e.id === 'functional-audit' && e.state === 'completa')
  const reminder = completed && packet.functional_rules_reviewed === false
    ? rulesReminder(await storyReference(root, packet.key, story.id)) : undefined
  return { ...result, reminder }
}

function compactDiscovery(discovery: Awaited<ReturnType<typeof auditDiscovery>>) {
  const { product } = discovery
  if (!product) return discovery
  return { ...discovery, product: { available: product.available, pendingOrder: product.pendingOrder.length,
    pendingMap: product.pendingMap.length, pendingBindings: product.pendingBindings.length, detail: 'nexo repos map' } }
}

function compactResume(packet: Awaited<ReturnType<typeof workContext>>) {
  const state = packet.progress
  if (!('current' in state)) return packet
  const open = state.current.filter(isOpen)
  const progress = { path: state.path, open, closed: state.current.length - open.length, review: state.review, next: state.next }
  const stage = packet.stageRecord
  const targets = (list: NonNullable<typeof stage>['first']) =>
    list.map(({ repo, ref, sha, changes }) => ({ repo, ref, sha, changes: changes?.length ?? 0 }))
  const stageRecord = stage && { ...stage, first: targets(stage.first), next: stage.next && targets(stage.next) }
  return { ...packet, progress, stageRecord }
}

// Adapta las operaciones de historia al contrato JSON del comando.
export async function workCommand(args: string[], root = process.cwd()) {
  if (args[0] === 'progress' && (args.length === 2 || args.length === 3 && args[2] === '--open')) {
    const { progress } = await workContext(root, args[1])
    const events = 'current' in progress ? progress.current : []
    return JSON.stringify(args[2] === '--open' ? events.filter(isOpen) : events, null, 2)
  }
  if (args[0] === 'story' && (args.length === 2 || args.length === 3 && args[2] === '--full')) {
    const key = await resolveKey(root, args[1])
    const { story, data } = await latestStory(root, base + key + '/')
    if (args[1] !== key && story.id !== args[1]) throw new Error('El índice de historias difiere de la revisión. Revisá la identidad y el origen.')
    if (args[2] === '--full') return data.toString().trimEnd()
    const { id, title, metadata, description, criteria, criterionIds, url } = story
    const comments = (story.comments ?? []).map(({ id, body }) => ({ id, resumen: Array.from(body).slice(0, 200).join('') }))
    return JSON.stringify({ id, title, metadata, description, criteria, criterionIds, url, comments }, null, 2)
  }
  const full = ['start', 'resume'].includes(args[0]) && args.at(-1) === '--full'
  if (full) args = args.slice(0, -1)
  if (args[0] === 'resume' && args.length === 2 || args[0] === 'context' && args.length === 3) {
    const activity = args[2]
    const packet = await workContext(root, args[1], activity, true)
    const discovery = !activity || activity === 'functional-audit' ? await auditDiscovery(root, packet.key) : undefined
    if (!activity && !full && discovery) return JSON.stringify({ ...compactResume(packet), discovery: compactDiscovery(discovery) })
    return JSON.stringify({ ...packet, discovery }, null, 2)
  }
  if (args[0] === 'record' && (args.length === 2 || args.length === 3 && args[2] === '--full')) {
    if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
    const input = await readMutation()
    const { saved, state, open, nextOpen, reminder } = await recordWork(root, args[1], input)
    if (args[2] === '--full') return JSON.stringify({ ...state, reminder }, null, 2)
    if (Array.isArray(input)) return JSON.stringify({ saved: saved.map(e => e.id), open, reminder })
    return JSON.stringify({ saved: saved[0].id, state: saved[0].state, open, next: nextOpen, reminder })
  }
  if (args[0] !== 'start') throw new Error('Consultá nexo work --help para elegir una acción.')
  const result = await startStory(root, args.slice(1))
  return JSON.stringify(full ? result : { ...result, discovery: compactDiscovery(result.discovery) }, null, 2)
}

// Recupera la fuente autorizada y guarda la revisión antes de devolver su identidad.
export async function startStory(root: string, args: string[]) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args.length === 1) {
    const reference = args[0]
    const provider = /^\d+$/.test(reference) ? 'azure' : 'jira'
    if (!project.config.integrations?.[provider] && /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(reference) && await localFile(root, reference + '.md'))
      args = ['local', reference + '.md']
    else args = [provider, reference]
  }
  const [provider, id] = args
  const direct = provider === 'jira' && args.length === 3 && ['--acli', 'mcp-unavailable'].includes(args[2])
  if (args.length !== 2 && !direct) throw new Error('Usá nexo work start local|jira|azure <referencia>, resume <identidad> o context <identidad> <actividad>.')
  if (provider !== 'local' && provider !== 'jira' && provider !== 'azure') throw new Error('Revisá el origen de la historia.')
  const jira = project.config.integrations?.jira
  const azure = project.config.integrations?.azure
  if (provider === 'jira') {
    if (!jira?.instance) throw new Error('Falta configurar Jira. Elegí el origen y método autorizado con nexo jira configure y retomá ' + id + '.')
    methodOf(jira)
  }
  if (provider === 'azure' && (!azure?.organization.trim() || !azure.project.trim()))
    throw new Error('Falta configurar Azure DevOps. Revisá la organización y proyecto con nexo setup y retomá ' + id + '.')
  await verifyKnowledge(root)
  if (provider === 'local') {
    pathParts(id)
    if (!id.toLowerCase().endsWith('.md')) throw new Error('Elegí una historia Markdown (.md).')
    const file = await localFile(root, id)
    if (!file) throw new Error('No encontramos el archivo local. Revisá su ruta dentro del proyecto y retomá la misma historia.')
    const markdown = file.toString()
    const identity = [provider, id]
    const discovery = await auditDiscovery(root, digest(JSON.stringify(identity)))
    const snapshot = await saveSnapshot(root, identity, markdownStory(id, markdown), markdown)
    return { ...snapshot, discovery, rulesReminders: await pendingRules(root, snapshot.key) }
  }
  const raw: Record<string, unknown> = provider === 'jira' && jira?.instance && (direct || jira.method === 'acli')
    ? await readProjectJira(root, jira, id, args[2] === 'mcp-unavailable' ? args[2] : undefined) : await readInput()
  const story = remoteStory(provider, raw)
  if (!isRecord(raw.fields)) throw new Error('La integración devolvió una historia sin campos. Revisá la respuesta de lectura antes de continuar.')
  if (story.id !== id) throw new Error('La clave recibida difiere de la solicitada.')
  const url = story.url && URL.canParse(story.url) ? new URL(story.url) : undefined
  const fields = isRecord(raw.fields) ? raw.fields : {}
  let identity: string[]
  if (provider === 'jira' && jira?.instance) {
    if (url?.origin !== jira.instance) throw new Error('No pudimos verificar el sitio de la historia.')
    identity = [provider, jira.instance, id]
  } else {
    if (!azure || fields['System.TeamProject'] !== azure.project || url?.hostname !== 'dev.azure.com' ||
        decodeURIComponent(url.pathname.split('/')[1]) !== azure.organization) throw new Error('No pudimos verificar el proyecto de Azure.')
    identity = [provider, azure.organization, azure.project, id]
  }
  const original = storyFields(provider, raw)
  const discovery = await auditDiscovery(root, digest(JSON.stringify(identity)))
  const snapshot = await saveSnapshot(root, identity, story, original, raw.rev ?? fields.updated ?? fields['System.ChangedDate'])
  return { ...snapshot, discovery, rulesReminders: await pendingRules(root, snapshot.key) }
}
