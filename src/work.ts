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
interface Revision { snapshot: string; date: string; changed: string[] }
const hashPattern = /^[0-9a-f]{64}$/

export async function saveSnapshot(root: string, identity: string[], story: Story, original: unknown, revision?: unknown) {
  const key = digest(JSON.stringify(identity))
  const dir = base + key + '/'
  const data = JSON.stringify({ identity, story, revision, original }, null, 2) + '\n'
  const snapshot = digest(data)
  const path = dir + 'revisiones/' + snapshot + '.json'
  const index = dir + 'historial.json'
  const raw = await localFile(root, index)
  const history: Revision[] = raw ? JSON.parse(raw.toString()) : []
  const previous = history.at(-1)
  const existing = await localFile(root, path)
  if (existing && existing.toString() !== data) throw new Error('El snapshot local cambió. Revisá su integridad.')
  const files: Files = new Map(), originals: Files = new Map()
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
  if (previous) {
    if (!hashPattern.test(previous.snapshot)) throw new Error('Revisá el historial de la historia.')
    const old = await localFile(root, dir + 'revisiones/' + previous.snapshot + '.json')
    if (!old || digest(old) !== previous.snapshot) throw new Error('Falta la revisión original o cambió su contenido.')
    const prior = JSON.parse(old.toString()).story
    changed = Object.keys({ ...prior, ...story }).filter(k =>
      JSON.stringify(prior[k]) !== JSON.stringify(story[k as keyof Story]))
    if (!changed.length) changed.push('fuente o revisión')
  } else {
    for (const note of new Set(Object.values(contextFiles).flat()))
      files.set(dir + note + '.md', '# ' + note + '\n\n')
  }
  history.push({ snapshot, date: new Date().toISOString(), changed })
  files.set(index, JSON.stringify(history, null, 2) + '\n')
  if (raw) originals.set(index, raw)
  await applyPlan(root, files, originals)
  return { key, path, changed, ...(previous ? { pendiente: 'Revisá los casos y resultados asociados al snapshot anterior.' } : {}) }
}

export async function workContext(root: string, key: string, activity?: string) {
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
  const results = dir + 'validaciones.json'
  if ((!activity || ['functional-validation', 'test-reporting', 'test-automation', 'automation-review', 'regression-analysis'].includes(activity)) && await localFile(root, results)) references.push(results)
  if (activity === 'test-automation' || activity === 'automation-review') references.push('.nexo/context/testing.md')
  return { key, revision: latest.snapshot, changed: latest.changed, references }
}

export async function workCommand(args: string[], root = process.cwd()) {
  const project = await readProject(root)
  if (!project) throw new Error('Ejecutá nexo init en este proyecto.')
  const [action, provider, id] = args
  if (action === 'resume' && args.length === 2 || action === 'context' && args.length === 3)
    return JSON.stringify(await workContext(root, provider, id), null, 2)
  const direct = provider === 'jira' && args.length === 4 && args[3] === '--acli'
  if (action !== 'start' || args.length !== 3 && !direct) throw new Error('Usá nexo work start local|jira|azure <referencia>, resume <identidad> o context <identidad> <actividad>.')
  if (provider === 'local') {
    const file = await localFile(root, id)
    if (!file) throw new Error('No encontramos el archivo local.')
    const markdown = file.toString()
    return JSON.stringify(await saveSnapshot(root, [provider, id], markdownStory(id, markdown), markdown), null, 2)
  }
  if (provider !== 'jira' && provider !== 'azure') throw new Error('Revisá el origen de la historia.')
  const scope = project.config.integrations?.[provider]
  if (!scope) throw new Error('La integración no está configurada en el proyecto.')
  const raw = direct ? readJira(scope, id) : await readInput()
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
  return JSON.stringify(await saveSnapshot(root, identity, story, original, raw.rev ?? raw.fields?.updated ?? raw.fields?.['System.ChangedDate']), null, 2)
}
