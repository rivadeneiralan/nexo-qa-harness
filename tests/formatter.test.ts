import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { formatterPlan } from '../src/formatter'
import { applyPlan, type Files } from '../src/install'
import { digest } from '../src/local-files'

test.each(['\n', '\r\n'])('instala y actualiza exclusiones literales con EOL %j', async eol => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-prettier-'))
  try {
    const ignore = join(root, '.prettierignore')
    const prefix = ['# Reglas del equipo', '*.tmp', ''].join(eol)
    const suffix = ['!equipo.tmp', '# Fin del equipo'].join(eol)
    await writeFile(ignore, prefix)
    const managed = 'docs/[qa]/!caso #[12].md'
    const hashes = { [managed]: digest('caso') }
    const install: Files = new Map([[managed, 'caso']])
    const originals: Files = new Map()
    await formatterPlan(root, install, originals, hashes)
    await applyPlan(root, install, originals)
    const first = await readFile(ignore, 'utf8')
    expect(first.split(eol)).toContain('/docs/\\[qa\\]/!caso #\\[12\\].md')
    expect(first.startsWith(prefix)).toBe(true)

    await writeFile(ignore, first + suffix)
    const next = '#notas/[otra].md'
    const updated = { ...hashes, [next]: digest('otra') }
    const files: Files = new Map([[next, 'otra']])
    const previous: Files = new Map()
    await formatterPlan(root, files, previous, updated)
    await applyPlan(root, files, previous)
    expect(await readFile(ignore, 'utf8')).toBe(first.replace('# nexo:qa' + eol,
      '# nexo:qa' + eol + '/#notas/\\[otra\\].md' + eol) + suffix)

    execFileSync('git', ['init', '--quiet'], { cwd: root })
    const names = [managed, next, 'docs/q/!caso #1.md', 'docs/[qa]/!caso #2.md',
      'copia/' + managed, 'archivo.tmp', 'equipo.tmp']
    const matches = execFileSync('git', ['-c', 'core.excludesFile=' + ignore, 'check-ignore', '--no-index', '-z', '--stdin'],
      { cwd: root, input: names.join('\0') + '\0', encoding: 'utf8' })
    expect(matches.split('\0').filter(Boolean)).toEqual([managed, next, 'archivo.tmp'])

    const repeat: Files = new Map()
    await formatterPlan(root, repeat, new Map(), updated)
    expect(repeat.size).toBe(0)
    await expect(formatterPlan(root, repeat, new Map(), { 'docs\\caso.md': digest('caso') }))
      .rejects.toThrow('Ruta no admitida')
  } finally { await rm(root, { recursive: true, force: true }) }
})
