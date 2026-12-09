import { execFileSync } from 'node:child_process'
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { cli, terminal } from './fixtures/terminal'
import { readSeedCatalog } from '../src/seeds'
import { version } from '../src/project'

test('el paquete instalado ofrece las plantillas completas y admite otra desde sus recursos', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-seed-pack-'))
  const npm = process.env.npm_execpath
  if (!npm) throw new Error('Ejecutá esta prueba con npm test.')
  const runNpm = (args: string[]) => execFileSync(process.execPath, [join(dirname(npm), 'npm-cli.js'), ...args,
    '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--cache', join(temp, 'cache')], { cwd: temp, encoding: 'utf8' })

  try {
    // Usamos las dependencias ya instaladas para que el piloto también funcione con la caché vacía.
    const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
    const deps = Object.entries<{ dev?: boolean }>(lock.packages).filter(([path, pkg]) => path && !pkg.dev)
    const packages: { name: string; filename: string; files: { path: string }[] }[] =
      JSON.parse(runNpm(['pack', '--json', resolve('.'), ...deps.map(([path]) => resolve(path))]))
    runNpm(['install', '--prefix', temp, ...packages.map(pkg => './' + pkg.filename)])
    const installed = join(temp, 'node_modules/nexo-qa-harness')
    const args = [...cli.slice(0, -1), join(installed, 'dist/cli.js')]
    const catalog = join(installed, 'examples/nexo-qa-seeds')
    const source = await readSeedCatalog()
    const shipped = packages.find(pkg => pkg.name === 'nexo-qa-harness')!.files.map(file => file.path)
    const expected = ['catalog.yaml', ...source.flatMap(entry => entry.paths.map(path => entry.path + '/' + path))]
    expect(shipped.filter(path => path.startsWith('examples/')).sort())
      .toEqual(expected.map(path => 'examples/nexo-qa-seeds/' + path).sort())
    const bundled = await readSeedCatalog(catalog)
    expect(bundled.map(e => e.id)).toEqual(source.map(e => e.id))
    for (const [index, entry] of bundled.entries()) {
      expect(entry.paths.sort()).toEqual(source[index].paths.sort())
      expect(entry.paths, entry.id).toContain('testing.md')
      expect(await readFile(join(entry.dir, 'README.md'), 'utf8')).toContain('(testing.md)')
      for (const path of entry.paths)
        expect(await readFile(join(entry.dir, path))).toEqual(await readFile(join(source[index].dir, path)))
    }

    await mkdir(join(catalog, 'lua'))
    await writeFile(join(catalog, 'lua/suite.lua'), 'return true')
    await writeFile(join(catalog, 'lua/package.json'), JSON.stringify({ scripts: {
      postinstall: 'node -e "require(\'fs\').writeFileSync(\'ejecutado.txt\', \'sí\')"'
    } }))
    await appendFile(join(catalog, 'catalog.yaml'), '\n  - { id: lua, name: Equipo Lua, path: lua, technologies: [Lua], description: Pruebas de dominio }\n')
    const entries = await readSeedCatalog(catalog)
    for (const [index, entry] of entries.entries()) {
      const root = join(temp, 'qa-' + entry.id)
      await mkdir(root)
      const result = await terminal(root, temp, 'init --headless', [
        ['¿Cómo querés trabajar', '\r'], ['¿Con qué asistentes', ' \r'], ['¿Qué plantilla', '\x1b[B'.repeat(index) + '\r'],
        ['¿Dónde querés preparar', '\r'], ['¿Querés inicializar Git', '\r'], ['¿Qué integraciones', '\r'],
        ['¿Dónde tenés clonados', '\r'], ['¿Querés aplicar', 'y\r']
      ], args)
      expect(result.code, result.output).toBe(0)
      expect(result.output).not.toMatch(/URL Git|rama, tag|¿Qué catálogo/)
      expect(parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8')).seed).toMatchObject({ id: entry.id, nexoVersion: version })
      for (const path of entry.paths) {
        const target = path.replace(/(^|\/)\.gitignore\.template$/, '$1.gitignore')
        if (target === '.prettierignore') {
          const original = await readFile(join(entry.dir, path), 'utf8')
          const ignore = await readFile(join(root, target), 'utf8')
          expect(ignore.startsWith(original)).toBe(true)
          expect(ignore.slice(original.length)).toMatch(/^\r?\n?# nexo:qa\r?\n(?:\/[^\r\n]+\r?\n)+# \/nexo:qa\r?\n$/)
        } else expect(await readFile(join(root, target))).toEqual(await readFile(join(entry.dir, path)))
      }
      expect(await readdir(root)).not.toContain('ejecutado.txt')
    }
    const project = join(temp, 'qa-lua')
    await writeFile(join(project, 'suite.lua'), 'edición del equipo')
    await writeFile(join(catalog, 'lua/suite.lua'), 'versión posterior')
    expect((await terminal(project, temp, 'update', [], args)).output).toContain('al día')
    expect(await readFile(join(project, 'suite.lua'), 'utf8')).toBe('edición del equipo')
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 90000)
