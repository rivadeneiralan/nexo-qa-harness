import { agentFile } from './agent-file.js'
import { catalogPath, catalogUrl, parseCatalog } from './activity-catalog.js'
import { readFile } from 'node:fs/promises'
import type { Files } from './install.js'
import { digest, localFile } from './local-files.js'
import { hosts, type Host } from './hosts.js'
export { digest, localFile } from './local-files.js'
export { hosts, type Host } from './hosts.js'

const block = (host: Host) => '<!-- nexo:qa -->\nPara trabajar con Nexo, leé .nexo/hosts/' + host + '.md.\n<!-- /nexo:qa -->\n'
export const instruction = block('codex')
const guidance = [
  'Cuando el QA pida «Auditar QA-123», aplicá functional-audit a esa clave. Para retomar, consultá nexo work context CLAVE ACTIVIDAD. Usá nexo work resume CLAVE si necesitás el estado general de la historia o el detalle de discovery. Atendé discovery del inicio o la reanudación: aplicá project-discovery en esta sesión si es inicial y revisá solo las fuentes afectadas si es parcial.',
  'Consultá el contexto de proyecto y las entradas, salidas, dependencias y permisos de la actividad en nexo activities --json. Conservá las notas en la historia y cerrá con el resultado y la siguiente decisión del QA.',
  'Cuando sea útil delegar, nexo delegate ACTIVIDAD [CLAVE] prepara las referencias para el agente nativo. Usá contexto independiente con el objetivo y las restricciones de esa actividad. Verificá sus fuentes antes de incorporar las conclusiones.',
  'Al iniciar una auditoría verificá que nexo-engram esté autorizado en el host y que mem_current_project coincida con memory.project. Si falta autorización, el ámbito difiere o existe captura o sincronización no autorizada, registrá el bloqueo local y retomá después de repararlo.',
  'Leé los criterios con nexo work story CLAVE. Consultá nexo schema COMANDO ACCIÓN antes de registrar. Para varios resultados del reporter usá validate import. Para varios casos, avances o hallazgos de una acción, enviá un arreglo.',
  'Usá los antecedentes de work context. Reutilizá esa selección para la misma revisión, actividad y fuentes. Consultá nexo learning recall TEMA solo para temas adicionales. Al retomar o cambiar una regla, verificá la versión y la fuente.',
  'Contrastá reglas con requisitos y validaciones. Documentá propuestas, correcciones, rechazos y postergaciones en la historia. Solo tras aprobación explícita del QA usá nexo learning confirm o retire con id, topic, text, source, confirmed y shareable. Para cambios indicá la versión aprobada en version.'
].join('\n\n')

// Genera en memoria los recursos del host y evita colisiones con skills ajenas.
export async function nativeFiles(assistants: Host[], mode: string, root?: string, managed: Record<string,string> = {}, pending?: Files) {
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
      const agent = agentFile(host, activity, catalog.profiles[activity.profile], skillPath)
      files.set(agent.path, agent.body)
      const body = await readFile(new URL('../skills/' + name + '/SKILL.md', import.meta.url), 'utf8')
      files.set(skillPath, skillPath === legacy ? body : body.replace('name: ' + name, 'name: nexo-' + name))
    }
    const hostName = host === 'codex' ? 'Codex' : 'Claude Code'
    const hostRule = host === 'codex' ? 'Para una revisión aislada de solo lectura, usá el sandbox de lectura del host.' :
      'Para revisión independiente usá el agente nexo-automation-review si está instalado y disponible en Claude Code.'
    files.set('.nexo/hosts/' + host + '.md', ['# Nexo para ' + hostName,guidance,hostRule,procedures.join('\n')].join('\n\n') + '\n')
  }
  return files
}

// Incorpora los recursos al plan conservando las instrucciones existentes del equipo.
export async function planNative(root: string, assistants: Host[], mode: string, files: Files, originals: Files, hashes: Record<string, string>) {
  for (const [path, content] of await nativeFiles(assistants, mode, root, hashes, files)) {
    const existing = await localFile(root, path)
    if (existing && files.has(path)) throw new Error('Colisión en ' + path)
    if (path !== 'AGENTS.md' && path !== 'CLAUDE.md') {
      if (files.has(path)) throw new Error('Colisión en ' + path + '. Revisá el recurso de la plantilla.')
      if (hashes[path] && existing) continue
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
    files.set(path, Buffer.concat([Buffer.from(base), Buffer.from(base.length ? '\n\n' : ''), Buffer.from(content)]))
    hashes[path] = digest(content)
  }
}

