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
  'Consultá .nexo/hosts/local.md si existe. Usá las preferencias del equipo para elegir el comando de arranque, el runner o el instrumento antes de aplicar los valores predeterminados. El contexto y las capacidades relevadas se consultan en .nexo/context/project.md y .nexo/context/testing.md. Respetá siempre las políticas del host, los permisos de Jira y del ambiente, la protección de credenciales y las aprobaciones del QA. Registrá PASS/FAIL solo tras una ejecución observada. Un hallazgo de análisis conserva su carácter de hallazgo.',
  'Cuando el QA pida «Auditar QA-123», aplicá functional-audit a esa clave. Para retomar, consultá nexo work context CLAVE ACTIVIDAD. Usá nexo work resume CLAVE si necesitás el estado general de la historia o el detalle de discovery. Atendé discovery del inicio o la reanudación: aplicá project-discovery en esta sesión si es inicial y revisá solo las fuentes afectadas si es parcial.',
  'Consultá el contexto de proyecto y las entradas, salidas, dependencias y permisos de la actividad en nexo activities --json. Conservá las notas en la historia y cerrá con el resultado y la siguiente decisión del QA. Si queda frontend, ofrecé Chrome con el navegador nativo o, si falta, el comando del runner visible del proyecto según functional-validation.',
  'Al iniciar una auditoría verificá que nexo-engram esté autorizado en el host y que mem_current_project coincida con memory.project. Si falta autorización, el ámbito difiere o existe captura o sincronización no autorizada, registrá el bloqueo local y retomá después de repararlo.',
  'Leé los criterios con nexo work story CLAVE. Consultá nexo schema COMANDO ACCIÓN antes de registrar. Para varios resultados del reporter usá validate import. Para varios casos, avances o hallazgos de una acción, enviá un arreglo.',
  'Usá los antecedentes de work context. Reutilizá esa selección para la misma revisión, actividad y fuentes. Consultá nexo learning recall TEMA solo para temas adicionales. Al retomar o cambiar una regla, verificá la versión y la fuente.',
  'Contrastá reglas con requisitos y validaciones. Documentá propuestas, correcciones, rechazos y postergaciones en la historia. Solo tras aprobación explícita del QA usá nexo learning confirm o retire con id, topic, text, source, confirmed y shareable. Para cambios indicá la versión aprobada en version.'
].join('\n\n')

function automaticDelegation(activities: Activity[]) {
  const triggers = activities.flatMap(a => a.delegation ? [
    '- ' + a.id + ': ' + a.delegation.trigger + ' Máximo en paralelo para esta actividad: ' + (a.delegation.maxParallel ?? 1) + '.'
  ] : [])
  return [
    '## Delegación automática',
    'Como coordinador, decidí si delegar según la complejidad, el volumen, la incertidumbre y el riesgo. Considerá el valor de una revisión independiente incluso para un único hallazgo crítico. Para finding-review agregá el ID del caso, el detalle propuesto, el criterio y la ruta de evidencia.',
    triggers.join('\n'),
    'Usá hasta 3 subagentes en paralelo. Si hace falta, continuá por tandas. Si el host no tiene subagentes disponibles, hacé la actividad en la sesión principal con la misma cobertura (fallback: host).',
    'Conservá la conversación con el QA, las preguntas, las autorizaciones, el navegador y la sesión. Solo vos decidís PASS/FAIL/descartado y hacés todas las escrituras en Nexo, incluidos work record, audit finding, validate e issue.',
    'Con el alcance de nexo audit CLAVE, elegí los repos con cambios pertinentes y los consumidores con un riesgo concreto respaldado por el mapa. Prepará la tanda con nexo delegate ACTIVIDAD CLAVE --repo ID [ID ...]. Combiná shared con cada entrada de packets. Conservá blocked, coverage, pending, pendingRepositories y subtaskChange en la historia principal. Contrastá las secciones "Impacto fuera de este repo" y sus fuentes.',
    'Reutilizá las conclusiones para el mismo objetivo, repo, revisión y referencias. Comprobá las fuentes citadas antes de registrar. Volvé a preparar el alcance si cambia la evidencia, el inventario, el mapa o la etapa.',
    'Después de cada delegación registrá un avance con nexo work record CLAVE. Usá la revision vigente, kind: actividad, id: DELEG-<actividad>-<n> con un número nuevo, state: completa y source con el ID del agente. En detail indicá perfil, modelo y esfuerzo efectivos si el host los muestra, alcance (repo o caso) y resultado (confirma, refuta, dudoso o una línea de resumen). Aclará si el modelo o esfuerzo efectivo es desconocido. En next indicá el paso que sigue. Agrupá los avances pendientes en una sola llamada con un arreglo por stdin.'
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
      'Para revisión independiente usá el agente nexo-automation-review si está instalado y disponible en Claude Code.'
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

