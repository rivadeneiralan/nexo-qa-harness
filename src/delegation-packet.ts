import { isRecord } from './json-input.js'

export const outputRule = 'Devolvé sólo conclusiones con referencias archivo:línea o ruta de evidencia, en no más de 40 líneas. No copies archivos, payloads ni credenciales. No escribas en .nexo/. Cerrá con una sección "Impacto fuera de este repo" de hasta 10 líneas adicionales: indicá qué expone o consume este repo de los componentes relacionados y qué podría romperse en ellos, o "ninguno detectado".'

// Reserva el salto de línea que agrega la CLI. Se mide el JSON final en bytes UTF-8.
const fits = (json: string) => Buffer.byteLength(json) < 4000

export function delegationPacket(packet: Record<string, unknown>) {
  const full = JSON.stringify(packet)
  if (fits(full)) return full
  const references = packet.references as string[]
  const storyDir = '.nexo/stories/' + packet.key + '/'
  const snapshot = references[0]
  const repo = isRecord(packet.repo) ? { ...packet.repo } : undefined
  const omitted: { field: string; source: string }[] = []
  const result: Record<string, unknown> = { ...packet, repo, truncated: true, omitted }
  const context = 'nexo work context ' + packet.key + ' ' + String(packet.agent).slice(5)
  const sources: [string, string][] = [
    ['antecedents', context], ['progress', storyDir + 'progreso.json'], ['criteria', snapshot], ['criterionIds', snapshot],
    ['caseStates', storyDir + 'validaciones.json'], ['selectedCases', storyDir + 'validaciones.json'],
    ['subtaskChange', storyDir + 'historial.json'], ['affectedCriteria', storyDir + 'historial.json'],
    ['repo.commits', String(repo?.path ?? '') + '/.git'], ['repo.branches', String(repo?.path ?? '') + '/.git'], ['repo.changes', storyDir + 'stages.json'],
    ['repo.references', snapshot], ['repo.labels', snapshot], ['repo.relations', '.nexo/context/components.json o .nexo/local/components.json'],
    ['references', context], ['changed', storyDir + 'historial.json'], ['recommended', '.nexo/activities.yaml'],
    ['activity', '.nexo/activities.yaml'], ['repo.ref', storyDir + 'stages.json'], ['repo.path', '.nexo/local/inventory.json o .nexo/local/repos.json']
  ]
  for (const [field, source] of sources) {
    const scoped = field.startsWith('repo.')
    const object = scoped ? repo : result
    const name = scoped ? field.slice(5) : field
    if (!object || object[name] === undefined) continue
    // Una referencia sólo conviene si cuesta menos que el contenido que reemplaza.
    const entry = { field, source }
    if (Buffer.byteLength(JSON.stringify(object[name])) <= Buffer.byteLength(JSON.stringify(entry))) continue
    delete object[name]
    if (field === 'references') result.references = [snapshot]
    omitted.push(entry)
    const json = JSON.stringify(result)
    if (fits(json)) return json
  }
  // Un catálogo local puede contener textos o identificadores arbitrariamente largos.
  const summary = { key: packet.key, revision: packet.revision, stage: packet.stage,
    ...(repo && { repo: { id: repo.id } }), references: [snapshot], restrictions: packet.restrictions, truncated: true,
    omitted: Object.keys(packet).filter(k => packet[k] !== undefined && !['key', 'revision', 'stage', 'restrictions'].includes(k)),
    sources: ['.nexo/activities.yaml', ...(packet.key ? [storyDir, 'nexo repos map', 'nexo repos inventory'] : references)] }
  const json = JSON.stringify(summary)
  if (fits(json)) return json
  return JSON.stringify({ truncated: true, restrictions: packet.restrictions,
    omitted: Object.keys(packet).filter(k => packet[k] !== undefined && k !== 'restrictions'),
    sources: ['.nexo/activities.yaml', '.nexo/stories/', '.nexo/local/'] })
}
