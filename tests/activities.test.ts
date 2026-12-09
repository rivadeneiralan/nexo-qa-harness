import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { parse, stringify } from 'yaml'
import { activitiesCommand, catalogUrl, parseCatalog } from '../src/activities'
test('valida los disparadores y el límite paralelo del catálogo', async () => {
  const catalog = parse(await readFile(catalogUrl, 'utf8'))
  const audit = catalog.activities.find((a: { id: string }) => a.id === 'functional-audit')
  expect((await parseCatalog(stringify(catalog))).activities.find(a => a.id === audit.id)?.delegation?.maxParallel).toBe(3)
  for (const rule of [{ trigger: ' ' }, ...[0, 4, 1.5, '2', null].map(maxParallel => ({ trigger: 'revisar', maxParallel }))]) {
    audit.delegation = rule
    await expect(parseCatalog(stringify(catalog))).rejects.toThrow('esquema')
  }
})

test('aplica la política declarada a ambos hosts y filtra por modo e integración', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-policy-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex, claude]\nintegrations: {jira: {}}')
    const c = parse(await readFile(catalogUrl, 'utf8'))
    c.profiles.detailed.codex.model = 'candidate'
    await writeFile(join(root, '.nexo/activities.yaml'), stringify(c))
    const [design] = JSON.parse(await activitiesCommand('test-design', root)).activities
    expect(design.recommended.codex).toMatchObject({ model: 'candidate', fallback: 'host' })
    expect(design.recommended.claude.effort).toBe('high')
    await expect(activitiesCommand('test-automation', root)).rejects.toThrow('modo')
    expect(JSON.parse(await activitiesCommand('read-story', root)).activities[0].sources).toEqual(['local', 'jira'])
    c.activities[1].skill = '../missing'
    await expect(parseCatalog(stringify(c))).rejects.toThrow('esquema')
  } finally { await rm(root, { recursive: true, force: true }) }
})
