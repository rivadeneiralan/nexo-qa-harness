import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const paths = process.argv.slice(2)
if (paths.length !== 2) throw new Error('Indicá los dos dist/cli.js compilados, primero el anterior.')
const [before, after] = paths.map(path => resolve(path))
const transport = fileURLToPath(new URL('../tests/fixtures/engram.cjs', import.meta.url))
const root = await mkdtemp(join(tmpdir(), 'nexo-cli-output-'))
const seed = join(root, 'base')
const key = 'QA-123'
const digest = value => createHash('sha256').update(value).digest('hex')

function command(cli, cwd, args, input) {
  return execFileSync(process.execPath, ['--require', transport, cli, ...args], {
    cwd, input: input === undefined ? '' : JSON.stringify(input), windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ENGRAM_DATA_DIR: join(cwd, 'engram-data'), ENGRAM_CLOUD_AUTOSYNC: '0', ENGRAM_URL: '' }
  })
}

async function prepare() {
  await mkdir(join(seed, '.nexo/local'), { recursive: true })
  await writeFile(join(seed, '.nexo/config.yaml'), 'mode: adopt\nassistants: [codex]')
  const clones = Array.from({ length: 50 }, (_, i) => ({
    id: digest('repo-' + i), path: 'repo-' + i, branches: [], remotes: [], refs: [], technologies: []
  }))
  await writeFile(join(seed, '.nexo/local/inventory.json'), JSON.stringify({ clones, roots: [], warnings: [], order: [], exceptions: {} }))
  await writeFile(join(seed, key + '.md'), '# Total del pedido\n## Criterios de aceptación\n- Mostrar el total del pedido.\n')
  const run = (args, row) => command(before, seed, args, row)
  run(['memory', 'enable'])
  const story = JSON.parse(run(['work', 'start', key]))
  const { revision } = JSON.parse(run(['work', 'resume', key]))
  const cases = Array.from({ length: 20 }, (_, i) => ({
    id: 'C-' + (i + 1), status: i % 3 ? 'PASS' : 'FAIL', observed: 'Total observado en el pedido de prueba ' + (i + 1) + '.', evidence: 'evidencias/caso-' + (i + 1) + '.txt'
  }))
  for (const { id } of cases)
    run(['validate', key, 'plan'], { revision, id, criterion: 'Total del pedido', expected: 'Muestra el importe confirmado para este pedido.' })
  for (const runId of ['primera', 'revalidación'])
    run(['validate', key, 'import'], { revision, runId, cases, source: 'execution', environment: 'qa', authorizedTestEnvironment: true, tool: 'runner local' })
  const targets = clones.slice(0, 7).map((clone, i) => ({
    repo: clone.id, ref: 'refs/remotes/origin/qa', sha: digest('head' + i).slice(0, 40),
    changes: Array.from({ length: 5 }, (_, j) => digest(i + '/' + j).slice(0, 40))
  }))
  await writeFile(join(seed, '.nexo/stories', story.key, 'stages.json'), JSON.stringify({ [revision]: { first: targets } }))
  return revision
}

async function measure(cli, name, revision, compact) {
  const cwd = join(root, name)
  await cp(seed, cwd, { recursive: true })
  const run = (args, row) => command(cli, cwd, args, row)
  const records = Array.from({ length: 10 }, (_, i) => ({
    revision, id: 'Q-' + (i + 1), kind: 'pregunta', state: i % 2 ? 'resuelta' : 'abierta', detail: 'Confirmar la regla del pedido ' + (i + 1) + '.', source: 'QA-123', next: 'Revisar el importe con el QA.'
  }))
  const findings = Array.from({ length: 6 }, (_, i) => ({
    revision, id: 'H-' + (i + 1), kind: 'código', criterion: 'Total del pedido', detail: 'El cálculo del importe difiere en el componente ' + (i + 1) + '.',
    source: 'componente-' + (i + 1), severity: 'media', impact: 'El pedido puede mostrar un total incorrecto.', action: 'Contrastar el cálculo con la regla.'
  }))
  const record = ['work', 'record', key], finding = ['audit', key, 'finding']
  const bytes = {}
  const batch = join(root, name + '-lote')
  if (compact) {
    await cp(seed, batch, { recursive: true })
    bytes['work record ×1 lote'] = command(cli, batch, record, records).length
    bytes['audit finding ×1 lote'] = command(cli, batch, finding, findings).length
  }
  bytes['work record ×10'] = records.reduce((sum, row) => sum + run(record, row).length, 0)
  bytes['audit finding ×6'] = findings.reduce((sum, row) => sum + run(finding, row).length, 0)
  for (const [label, args] of [
    ['work resume', ['work', 'resume', key]],
    ['work context functional-audit', ['work', 'context', key, 'functional-audit']],
    ['validate', ['validate', key]]
  ]) bytes[label] = run(args).length
  if (compact) {
    bytes['validate --latest'] = run(['validate', key, '--latest']).length
    assert.ok(bytes['work resume'] < 5000, 'La reanudación de la historia sintética debe entrar en 5 KB.')
  }

  // Ambos binarios leen la misma historia para comprobar también la equivalencia byte a byte.
  if (compact) {
    for (const [args, input] of [[['work', 'resume', key]], [record, records.at(-1)], [finding, findings.at(-1)], [['work', 'start', key]]])
      assert.deepEqual(run([...args, '--full'], input), command(before, cwd, args, input))
    assert.deepEqual(run(['audit', key, 'summary']), command(before, cwd, ['audit', key, 'summary']))
    for (const args of [['audit', key, 'summary'], ['work', 'progress', key]])
      assert.deepEqual(command(cli, batch, args), run(args))
  }
  return bytes
}

try {
  const revision = await prepare()
  const old = await measure(before, 'anterior', revision, false)
  const current = await measure(after, 'nueva', revision, true)
  console.log('| Comando | Anterior (B) | Nueva (B) | Diferencia (B) |\n|---|---:|---:|---:|')
  for (const label of ['work resume', 'work context functional-audit', 'audit finding ×6', 'audit finding ×1 lote', 'work record ×10', 'work record ×1 lote', 'validate', 'validate --latest']) {
    const previous = old[label]
    console.log('| ' + [label, previous ?? 'N/D', current[label], previous === undefined ? '—' : current[label] - previous].join(' | ') + ' |')
  }
} finally { await rm(root, { recursive: true, force: true }) }
