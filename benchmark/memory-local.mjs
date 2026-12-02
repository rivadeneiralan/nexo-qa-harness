import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const baseline = process.argv[2]
if (!baseline) throw new Error('Indicá el dist/cli.js compilado de la revisión anterior.')
const inputs = new URL('./inputs/', import.meta.url)
const current = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
const root = await mkdtemp(join(tmpdir(), 'nexo-benchmark-memoria-'))
const facts = { id: 'D1', topic: 'envios', text: 'Retiro gratuito.', source: 'decision.md', shareable: true, confirmed: true }

async function run(name, cli) {
  const cwd = join(root, name)
  await mkdir(join(cwd, '.nexo'), { recursive: true })
  await writeFile(join(cwd, '.nexo/config.yaml'), 'mode: libre\nassistants: [codex]\nintegrations: {jira: {instance: "https://fixture.invalid", method: mcp}}\n')
  for (const file of ['pedido.md', 'decision.md', 'ENV-2.md', 'cambio-retiro.md'])
    await writeFile(join(cwd, file), await readFile(new URL(file, inputs)))
  const env = { ...process.env, ENGRAM_DATA_DIR: join(cwd, 'engram-data'), ENGRAM_CLOUD_AUTOSYNC: '0', ENGRAM_URL: '' }
  const invoke = (args, input) => execFileSync(process.execPath, [cli, ...args], {
    cwd, env, input: input === undefined ? '' : JSON.stringify(input), encoding: 'utf8', windowsHide: true
  })
  if (name === 'unified-memory') invoke(['memory', 'enable'])
  const start = async (key, source) => {
    const description = await readFile(join(cwd, source), 'utf8')
    return JSON.parse(invoke(['work', 'start', 'jira', key], { key, self: 'https://fixture.invalid/rest/api/3/issue/' + key, fields: { summary: key, description, labels: ['envios'] } })).key
  }
  const rows = []
  function measure(scenario, key, expected, resume = false) {
    const started = performance.now()
    const args = resume ? ['work', 'resume', key] : ['work', 'context', key, 'test-design']
    const response = spawnSync(process.execPath, ['--import', new URL('./observe-memory.mjs', import.meta.url).href, cli, ...args], {
      cwd, env, encoding: 'utf8', windowsHide: true
    })
    if (response.status !== 0) throw new Error(response.stderr || 'El CLI no respondió.')
    const packet = response.stdout
    const counts = JSON.parse(response.stderr.trim().split(/\r?\n/).at(-1))
    const milliseconds = Math.round(performance.now() - started)
    const { antecedents } = JSON.parse(packet)
    assert.deepEqual(antecedents.map(r => [r.text, r.source]), expected ? [[expected.text, expected.source]] : [])
    rows.push({ workflow: name, scenario, ...counts, bytes: Buffer.byteLength(packet), milliseconds, verifiedRules: antecedents.length })
  }
  const first = await start('ENV-1', 'pedido.md')
  measure('memory-first', first)
  invoke(['learning', 'confirm'], facts)
  const second = await start('ENV-2', 'ENV-2.md')
  measure('memory-followup', second, facts)
  measure('memory-resume', second, facts, true)
  const changed = { ...facts, version: 1, text: 'Retiro con tarifa fija de 2.', source: 'cambio-retiro.md' }
  invoke(['learning', 'confirm'], changed)
  measure('memory-change', second, changed)
  return rows
}

try {
  const prior = await run('legacy-memory', resolve(baseline))
  const after = await run('unified-memory', current)
  console.table([...prior, ...after])
} finally { await rm(root, { recursive: true, force: true }) }
