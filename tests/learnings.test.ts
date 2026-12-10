import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, vi } from 'vitest'
import { learn, recall, migrateKnowledge } from '../src/learnings'
import { progress } from '../src/progress'
import { validation } from '../src/validation'
import { learningCommand } from '../src/learnings'
import { recordWork, saveSnapshot, workContext } from '../src/work'
import { applyPlan } from '../src/install'
import { memoryPlan } from '../src/memory'
import { digest } from '../src/native'
import { withEngram, type EngramCall } from '../src/engram-mcp'

const observations = new Map<number, { project: string; title: string; content: string }>()
let badRead = false
vi.mock('../src/engram-mcp', async original => process.env.NEXO_TEST_REAL_ENGRAM ? original() : ({
  release: '3.7.2',
  withEngram: async (_root: string, project: string, work: (call: EngramCall) => Promise<unknown>) => work(async (name, args) => {
    if (name === 'mem_search') return { project, results: [...observations].filter(([,o]) => o.project === project && String(args.query).split(' ').some(t => o.title.split(' ').includes(t))).map(([id,o]) =>
      ({ id, project, scope: 'project', type: 'decision', title: o.title, preview: o.content.slice(0, 40), truncated: true })) }
    if (name === 'mem_get_observation') {
      const o = observations.get(Number(args.id))!
      return { project, result: '#' + args.id + ' [decision] ' + o.title + '\n' + (badRead ? '{}' : o.content) + '\nProject: ' + o.project + '\nScope: project' }
    }
    if (name === 'mem_update') expect(args.expected_project).toBe(project)
    else expect(args.capture_prompt).toBe(false)
    observations.set(Number(args.id ?? observations.size + 1), { project, title: String(args.title), content: String(args.content) })
    return { project, truncation: { truncated: false } }
  })
}))

async function configure(root: string) {
  await mkdir(join(root, '.nexo/context'), { recursive: true })
  const plan = await memoryPlan(root, ['codex', 'claude'], undefined, false, '3.7.2')
  plan.files.set('.nexo/config.yaml', JSON.stringify({ mode: 'libre', assistants: ['codex','claude'], memory: plan.memory }))
  await applyPlan(root, plan.files, plan.originals)
}

test('migra una vez, aísla proyectos y recupera la versión aprobada para otra historia', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-learn-'))
  const other = join(root, 'otro')
  const fact = { id: 'zona', topic: 'pagos', source: 'reglas.md', text: 'El cobro exige zona. '.repeat(20), confirmed: true, shareable: true }
  try {
    vi.stubEnv('ENGRAM_DATA_DIR', join(root, 'almacén'))
    await configure(root)
    await configure(other)
    await writeFile(join(root, fact.source), 'Zona obligatoria')
    expect(await recall(root, ['pagos'])).toEqual([])
    const first = await saveSnapshot(root, ['jira', 'fixture', 'QA-9'], { origin: 'jira', id: 'QA-9', criteria: ['Confirmar zona'] }, {})
    const firstPacket = await workContext(root, first.key, 'functional-audit')
    expect(firstPacket.antecedents).toEqual([])
    await progress(root, '.nexo/stories/' + first.key + '/', firstPacket.revision, { id: 'zona', kind: 'aprendizaje', state: 'propuesta',
      detail: 'Revisar la regla de zona con el QA', source: first.path, next: 'Esperar confirmación', revision: firstPacket.revision })
    expect(await recall(root, ['pagos'])).toEqual([])
    const backup = join(root, '.nexo/context/reglas.json')
    const legacy = JSON.stringify([{ id: fact.id, topic: fact.topic, text: fact.text, source: fact.source, fingerprint: digest('Zona obligatoria') }])
    await writeFile(backup, legacy)
    await expect(recall(root, ['pagos'])).rejects.toThrow('migrate')
    expect(await migrateKnowledge(root)).toBe(1)
    expect(await migrateKnowledge(root)).toBeUndefined()
    expect(await readFile(backup, 'utf8')).toBe(legacy)
    await expect(learn(root, { ...fact, text: 'token=privado' })).rejects.toThrow('privados')
    await expect(learn(root, { ...fact, confirmed: false })).rejects.toThrow('QA')
    await expect(learn(root, { ...fact, source: '../reglas.md' })).rejects.toThrow()
    expect(await recall(other, ['pagos'])).toEqual([])
    const identity = join(other, '.engram/config.json')
    const own = await readFile(identity)
    await writeFile(identity, await readFile(join(root, '.engram/config.json')))
    await expect(recall(other, ['pagos'])).rejects.toThrow('project_name')
    await writeFile(identity, own)
    expect(await recall(root, ['ventas'])).toEqual([])
    const { key } = await saveSnapshot(root, ['jira', 'fixture', 'QA-10'], { origin: 'jira', id: 'QA-10', metadata: { labels: ['pagos'] } }, {})
    const packet = await workContext(root, key, 'test-design')
    const rule = packet.antecedents[0]
    expect(rule).toMatchObject({ topic: 'pagos', text: fact.text, source: 'reglas.md', version: 1 })
    await validation(root, key, 'design', { id: 'reg-zona', revision: packet.revision, criterion: 'Regresión de pagos',
      risk: [rule.id, rule.version, rule.source].join(' / '), data: 'Pedido local', steps: ['Confirmar cobro'], expected: rule.text, technique: 'Regresión dirigida' })
    expect((await validation(root, key)).cases?.[0]).toMatchObject({ risk: 'zona / 1 / reglas.md', attempts: [] })
    await writeFile(join(root, 'reglas.md'), 'Ahora la zona es opcional.')
    expect((await recall(root, ['pagos']))[0].status).toContain('discrepancia')
    const change = { ...fact, text: 'Zona opcional.', version: 1 }
    expect((await learn(root, change)).version).toBe(2)
    expect((await learn(root, change)).version).toBe(2)
    expect((await recall(root, ['pagos']))[0].text).toBe('Zona opcional.')
    await expect(learn(root, change, true)).rejects.toThrow('versión')
    expect((await learn(root, { ...change, version: 2 }, true)).version).toBe(3)
    expect(await recall(root, ['pagos'])).toEqual([])
    const saved = JSON.parse(await learningCommand(['show', 'zona'], root))
    expect(saved.rule).toMatchObject({ version: 3, state: 'retired' })
    if (process.env.NEXO_TEST_REAL_ENGRAM) {
      const history = await withEngram(root, saved.rule.project, call => call('mem_get_observation', {
        project: saved.rule.project, id: saved.observation, include_history: true
      }))
      expect(history.history.map((old: { content: string }) => JSON.parse(old.content).version)).toEqual([1, 2])
    }
    expect((await validation(root, key)).cases?.[0].attempts).toEqual([])
    expect(await readFile(backup, 'utf8')).toBe(legacy)
  } finally { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }) }
})

test.skipIf(!!process.env.NEXO_TEST_REAL_ENGRAM)('una lectura truncada bloquea la activación y se puede reintentar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-migrate-'))
  try {
    await configure(root)
    await writeFile(join(root, 'a.md'), 'dato')
    const original = JSON.stringify([{ id:'A', topic:'ventas', text:'Dato', source:'a.md', fingerprint:digest('dato') }])
    await writeFile(join(root, '.nexo/context/reglas.json'), original)
    badRead = true
    await expect(migrateKnowledge(root)).rejects.toThrow('incompleto')
    await expect(recall(root, ['ventas'])).rejects.toThrow('migrate')
    badRead = false
    expect(await migrateKnowledge(root)).toBe(1)
    expect(await recall(root, ['ventas'])).toHaveLength(1)
  } finally { badRead = false; await rm(root, { recursive: true, force: true }) }
})

test.skipIf(!!process.env.NEXO_TEST_REAL_ENGRAM)('la revisión de reglas sigue pendiente si el guardado no se verifica', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-review-save-'))
  try {
    await configure(root)
    const { key, path } = await saveSnapshot(root, ['jira', 'fixture', 'QA-91'], { origin: 'jira', id: 'QA-91' }, {})
    const { revision } = await workContext(root, key)
    const entry = { revision, id: 'zona-91', kind: 'aprendizaje', state: 'propuesta', detail: 'Zona requerida', source: path, next: 'Confirmar' }
    await recordWork(root, key, entry)
    const fact = { id: entry.id, topic: 'pagos', text: entry.detail, source: path, confirmed: true, shareable: true }
    const close = { ...entry, id: 'functional-rules-review', state: 'aprobada', confirmed: true, functional_rules_reviewed: true }
    badRead = true
    await expect(learn(root, fact)).rejects.toThrow()
    await expect(recordWork(root, key, close)).rejects.toThrow('revisión completa')
    expect((await workContext(root, key)).functional_rules_reviewed).toBe(false)
    badRead = false
    const saved = await learn(root, fact)
    expect(saved.version).toBe(1)
    await recordWork(root, key, { ...entry, state: 'aprobada', detail: 'Guardada versión ' + saved.version })
    await recordWork(root, key, close)
    expect((await workContext(root, key)).functional_rules_reviewed).toBe(true)
  } finally { badRead = false; await rm(root, { recursive: true, force: true }) }
})
