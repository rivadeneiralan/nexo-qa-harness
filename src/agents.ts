import { delegationPacket, outputRule } from './delegation-packet.js'
import { validation } from './validation.js'
import { projectActivities } from './activities.js'
import { delegationRepo } from './audit.js'
import { verifyKnowledge } from './learnings.js'
import { isOpen, progress } from './progress.js'
import { latestStory, workContext } from './work.js'
export { agentFile } from './agent-file.js'

async function scopedContext(root: string, key: string, activity: string, repo: string) {
  await verifyKnowledge(root)
  const context = await workContext(root, key, activity, false)
  const dir = '.nexo/stories/' + context.key + '/'
  const { story, source } = await latestStory(root, dir)
  if (source !== context.references[0]) throw new Error('Cambió la revisión de la historia. Volvé a preparar el paquete.')
  const state = await progress(root, dir, context.revision)
  return { key: context.key, revision: context.revision, stage: context.stage, references: context.references,
    criteria: story.criteria, criterionIds: story.criterionIds, progress: { path: state.path, open: state.current.filter(isOpen) },
    repo: await delegationRepo(root, story, repo, context.stageRecord) }
}

// Prepara referencias acotadas para que el host pueda delegar la actividad.
export async function delegation(args: string[], root = process.cwd()) {
  const [id, key, flag, repo] = args
  if (!id || (args.length > 2 && !(args.length === 4 && flag === '--repo' && repo)) || key?.startsWith('--'))
    throw new Error('Usá nexo delegate ACTIVIDAD [IDENTIDAD [--repo ID]].')
  const [activity] = (await projectActivities(id, root)).activities
  if (!activity.skill) throw new Error('Esta actividad se ejecuta directamente con la herramienta.')
  let context
  if (id === 'project-discovery') {
    if (key) throw new Error('El relevamiento utiliza el contexto del proyecto.')
    context = { references: ['.nexo/context/project.md', '.nexo/context/testing.md'] }
  } else {
    if (!key) throw new Error('Indicá la identidad que obtuviste con nexo work start.')
    context = repo ? await scopedContext(root, key, id, repo) : await workContext(root, key, id)
  }
  let selectedCases: string[] | undefined
  if (key && id === 'test-automation' && context.references.some(path => path.endsWith('/validaciones.json'))) {
    const state = await validation(root, key)
    selectedCases = state.cases?.filter(s => s.selected).map(s => s.id)
    if (!selectedCases?.length) throw new Error('Elegí los casos que querés automatizar con nexo validate IDENTIDAD select.')
  }
  return delegationPacket({ selectedCases, agent: 'nexo-' + id, activity: activity.name, recommended: 'recommended' in activity ? activity.recommended : undefined, ...context,
    restrictions: 'Usá solo las referencias pertinentes y respetá los permisos vigentes. ' + outputRule })
}
