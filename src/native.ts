import { defaultDelegation, type DelegationMode } from './config.js'
import { agentFile } from './agent-file.js'
import { catalogPath, catalogUrl, parseCatalog, type Activity } from './activity-catalog.js'
import { readFile } from 'node:fs/promises'
import type { Files } from './install.js'
import { digest, localFile } from './local-files.js'
import { hosts, instructionBlock as block, sharedInstructions, type Host } from './hosts.js'
export { digest, localFile } from './local-files.js'
export { hosts, type Host } from './hosts.js'

export const instruction = block('codex') + '\n'
const guidance = [
  'Hablale al QA como a un colega: usá español claro y voseo natural. Empezá por el resultado, la pregunta o la decisión. Cuando ayude, explicá la causa conocida, el impacto y cómo seguir. Si falta un requisito, indicá dónde resolverlo y qué trabajo puede continuar. Pedí solo las decisiones necesarias. Evitá el relleno, las repeticiones y el lenguaje comercial.',
  'Dale al tema el espacio que necesita. Usá texto y Markdown básico que se lean en la terminal, el escritorio y el IDE. Marcá los ejemplos como ilustrativos y distinguí lo observado de hipótesis y propuestas. Respetá el formato de cada actividad. Conservá criterios, tablas completas de ejecuciones y hallazgos, evidencias, referencias, riesgos, incertidumbres y bloqueos. Al comunicar una revisión delegada, incluí sus conclusiones y los límites que afectan la decisión del QA.',
  'Consultá .nexo/hosts/local.md si existe. Usá las preferencias del equipo para elegir el comando de arranque, el runner o el instrumento antes de aplicar los valores predeterminados. El contexto y las capacidades relevadas se consultan en .nexo/context/project.md y .nexo/context/testing.md. Respetá siempre las políticas del host, los permisos de Jira y del ambiente, la protección de credenciales y las aprobaciones del QA. Registrá PASS/FAIL solo tras una ejecución observada. Un hallazgo de análisis conserva su carácter de hallazgo.',
  'Cuando el QA pida «Auditar QA-123», aplicá functional-audit a esa clave. Para retomar, consultá nexo work context CLAVE ACTIVIDAD. Usá nexo work resume CLAVE si necesitás el estado general de la historia o el detalle de discovery. Atendé discovery del inicio o la reanudación: aplicá project-discovery en esta sesión si es inicial y revisá solo las fuentes afectadas si es parcial.',
  'Consultá el contexto de proyecto y las entradas, salidas, dependencias y permisos de la actividad en nexo activities --json. Conservá las notas en la historia. Al cerrar, comunicá el resultado y pedí una decisión si queda algo que el QA deba resolver. Si queda frontend, ofrecé Chrome con el navegador nativo o, si falta, el comando del runner visible del proyecto según functional-validation.',
  'Antes de obtener la historia, aplicá la verificación inicial liviana de project-discovery: configuración, origen elegido, Engram autorizado y mem_current_project coincidente con memory.project, e integración autorizada. Si falta autorización, el ámbito difiere o existe captura o sincronización no autorizada, conservá el bloqueo y retomá la misma clave tras repararlo. No repitas una lectura de historia ni hagas discovery completo antes de obtenerla.',
  'Leé los criterios con nexo work story CLAVE. Consultá nexo schema COMANDO ACCIÓN antes de registrar. Para varios resultados del reporter usá validate import. Para varios casos, avances o hallazgos de una acción, enviá un arreglo.',
  'Usá los antecedentes de work context. Reutilizá esa selección para la misma revisión, actividad y fuentes. Consultá nexo learning recall TEMA solo para temas adicionales. Al retomar o cambiar una regla, verificá la versión y la fuente.',
  'Contrastá reglas con requisitos y validaciones. Documentá propuestas, correcciones, rechazos y postergaciones en la historia. Solo tras aprobación explícita del QA usá nexo learning confirm o retire con id, topic, text, source, confirmed y shareable. Para cambios indicá la versión aprobada en version.',
  'Mostrá los recordatorios rulesReminders de work start sin interrumpir la auditoría actual. Al finalizar, incluso si todo fue PASS o se descartó el último hallazgo, aplicá el cierre y la revisión de reglas de test-reporting. Si el QA solicita listar reglas de una historia anterior, retomá su identidad y aplicá ese procedimiento.'
].join('\n\n')

function automaticDelegation(activities: Activity[]) {
  const triggers = activities.flatMap(a => a.delegation ? [
    '- ' + a.id + ': ' + a.delegation.trigger + ' Máximo en paralelo para esta actividad: ' + (a.delegation.maxParallel ?? 1) + '.'
  ] : [])
  return [
    '## Delegación automática',
    'Como coordinador, cuando se cumpla uno de los triggers siguientes, solicitá efectivamente al host la ejecución del agente nativo nexo-<actividad> correspondiente. Esperá su dictamen cuando sea necesario y contrastalo antes de consolidar. Si no se cumple el trigger, no delegues. Para finding-review agregá el ID del caso, el detalle propuesto, el criterio y la ruta de evidencia.',
    triggers.join('\n'),
    'Usá hasta 3 subagentes en paralelo. Si hace falta, continuá por tandas. Si el host no reconoce al agente, no tiene subagentes disponibles o falla la invocación, hacé la actividad en la sesión principal con la misma cobertura cuando sea posible (fallback: host). No la presentes como revisión independiente.',
    'Conservá la conversación con el QA, las preguntas, las autorizaciones, el navegador y la sesión. No delegues Chrome visible, navegador nativo, runner headed, autenticación, SSO/MFA ni pruebas de pantalla. El análisis de frontend delegado es solo de lectura, sin navegador ni credenciales. Solo vos decidís PASS/FAIL/descartado y hacés todas las escrituras en Nexo, incluidos work record, audit finding, validate e issue.',
    'Con el alcance de nexo audit CLAVE, elegí los repos con cambios pertinentes y los consumidores con un riesgo concreto respaldado por el mapa. Prepará la tanda con nexo delegate ACTIVIDAD CLAVE --repo ID [ID ...]. Combiná shared con cada entrada de packets. Conservá blocked, coverage, pending, pendingRepositories y subtaskChange en la historia principal. Contrastá las secciones "Impacto fuera de este repo" y sus fuentes.',
    'Preparar el paquete con nexo delegate no ejecuta al agente. Invocá la herramienta nativa del host con el paquete y el agente especializado. Reutilizá las conclusiones para el mismo objetivo, repo, revisión y referencias. Comprobá las fuentes citadas antes de registrar. Volvé a preparar el alcance si cambia la evidencia, el inventario, el mapa o la etapa.',
    'Después de cada delegación efectivamente realizada registrá un avance con nexo work record CLAVE. Usá la revision vigente, kind: actividad, id: DELEG-<actividad>-<n> con un número nuevo, state: completa y source con el ID del agente y la referencia al resultado. En detail indicá perfil, modelo y esfuerzo efectivos si el host los muestra, alcance (repo o caso) y resultado (confirma, refuta, dudoso o una línea de resumen). Aclará si el modelo o esfuerzo efectivo es desconocido. En next indicá el paso que sigue. Agrupá los avances pendientes en una sola llamada con un arreglo por stdin. Si el host no confirma la ejecución, indicá que no está verificada y no registres una delegación efectiva. En el reporte final indicá la participación real y su alcance; si no hubo, explicá en una línea el motivo.'
  ].join('\n\n')
}

// Genera en memoria los recursos del host y evita colisiones con skills ajenas.
export async function nativeFiles(assistants: Host[], mode: string, root?: string, managed: Record<string,string> = {}, pending?: Files, delegation: DelegationMode = defaultDelegation) {
  const data = await readFile(catalogUrl)
  const catalog = await parseCatalog(data.toString())
  const files: Files = new Map([[catalogPath, data]])
  const activities = catalog.activities.filter(a => a.skill && a.modes.includes(mode))
  for (const host of assistants) {
    if (!Object.hasOwn(hosts, host)) throw new Error('Revisá los asistentes en .nexo/config.yaml. Podés elegir Codex, Claude Code o ambos.')
    const { instructions, skills } = hosts[host]
    files.set(instructions, block(host))
    const procedures: string[] = []
    for (const activity of activities) {
      const name = activity.skill!
      const legacy = skills + '/' + name + '/SKILL.md'
      const prefixed = skills + '/nexo-' + name + '/SKILL.md'
      const collision = root && !managed[legacy] && (await localFile(root, legacy) || pending?.has(legacy))
      const skillPath = collision || managed[prefixed] ? prefixed : legacy
      procedures.push('- ' + activity.id + ' · ' + skillPath)
      const agent = agentFile(host, activity, catalog.profiles[activity.profile], skillPath, delegation)
      files.set(agent.path, agent.body)
      const body = await readFile(new URL('../skills/' + name + '/SKILL.md', import.meta.url), 'utf8')
      files.set(skillPath, skillPath === legacy ? body : body.replace('name: ' + name, 'name: nexo-' + name))
    }
    const hostName = host === 'codex' ? 'Codex' : 'Claude Code'
    const hostRule = delegation === 'off' ? 'Hacé las actividades en la sesión principal. La delegación automática está desactivada en este proyecto.' : host === 'codex' ? 'Para una revisión aislada de solo lectura, usá el sandbox de lectura del host.' :
      'Para una revisión de automatización solicitada, usá el agente nexo-automation-review si está instalado y disponible en Claude Code.'
    files.set('.nexo/hosts/' + host + '.md', ['# Nexo para ' + hostName, guidance, delegation === 'auto' ? automaticDelegation(activities) : '', hostRule, procedures.join('\n')].filter(Boolean).join('\n\n') + '\n')
  }
  return files
}

// Incorpora los recursos al plan conservando las instrucciones existentes del equipo.
export async function planNative(root: string, assistants: Host[], mode: string, files: Files, originals: Files, hashes: Record<string, string>, delegation: DelegationMode = defaultDelegation, refreshAgents = false) {
  for (const [path, content] of await nativeFiles(assistants, mode, root, hashes, files, delegation)) {
    const existing = await localFile(root, path)
    if (existing && files.has(path)) throw new Error('Colisión en ' + path)
    if (!sharedInstructions(path)) {
      if (files.has(path)) throw new Error('Colisión en ' + path + '. Revisá el recurso de la plantilla.')
      if (hashes[path] && existing) {
        const agentResource = path.startsWith('.nexo/hosts/') || path.includes('/agents/')
        if (!refreshAgents || !agentResource || digest(content) === hashes[path]) continue
        if (digest(existing) !== hashes[path]) throw new Error('Revisá el recurso modificado antes de cambiar la delegación: ' + path)
        originals.set(path, existing)
      }
      files.set(path, content)
      hashes[path] = digest(content)
      continue
    }
    const base = files.get(path) ?? existing ?? ''
    if (base.toString().includes('<!-- nexo:qa -->')) {
      if (hashes[path]) continue
      throw new Error('Nexo encontró una sección propia sin registrar. Revisá ' + path)
    }
    if (existing) originals.set(path, existing)
    const eol = base.toString().includes('\r\n') ? '\r\n' : '\n'
    const separator = base.toString().endsWith(eol + eol) || !base.length ? '' : base.toString().endsWith(eol) ? eol : eol + eol
    files.set(path, Buffer.concat([Buffer.from(base), Buffer.from(separator + content + eol)]))
    hashes[path] = digest(content)
  }
}

