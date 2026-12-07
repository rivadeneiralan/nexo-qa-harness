import { validation } from './validation.js'
import { projectActivities } from './activities.js'
import { workContext } from './work.js'
export { agentFile } from './agent-file.js'

// Prepara referencias acotadas para que el host pueda delegar la actividad.
export async function delegation(args: string[], root = process.cwd()) {
  const [id, key] = args
  if (!id || args.length > 2) throw new Error('Usá nexo delegate ACTIVIDAD [IDENTIDAD].')
  const [activity] = (await projectActivities(id, root)).activities
  if (!activity.skill) throw new Error('Esta actividad se ejecuta directamente con la herramienta.')
  let context
  if (id === 'project-discovery') {
    if (key) throw new Error('El relevamiento utiliza el contexto del proyecto.')
    context = { references: ['.nexo/context/project.md', '.nexo/context/testing.md'] }
  } else {
    if (!key) throw new Error('Indicá la identidad que obtuviste con nexo work start.')
    context = await workContext(root, key, id)
  }
  let selectedCases: string[] | undefined
  if (key && id === 'test-automation' && context.references.some(path => path.endsWith('/validaciones.json'))) {
    const state = await validation(root, key)
    selectedCases = state.cases?.filter(s => s.selected).map(s => s.id)
    if (!selectedCases?.length) throw new Error('Elegí los casos que querés automatizar con nexo validate IDENTIDAD select.')
  }
  return JSON.stringify({ selectedCases, agent: 'nexo-' + id, activity: activity.name, recommended: 'recommended' in activity ? activity.recommended : undefined, ...context,
    restrictions: 'Usá solo las referencias pertinentes, respetá los permisos vigentes y devolvé hallazgos trazables.' }, null, 2)
}
