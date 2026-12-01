import { spawn, execFileSync } from 'node:child_process'
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { parse } from 'yaml'

const cli = process.env.NEXO_TEST_CLI || resolve('dist/cli.js')
type Step = [prompt: string, keys: string]

function terminal(cwd: string, configDir: string, command: string, steps: Step[] = []) {
  return new Promise<{ code: number | null; output: string }>((done, reject) => {
    const proc = spawn(process.execPath, [cli, command], { cwd, timeout: 8000,
      env: { ...process.env, APPDATA: configDir, XDG_CONFIG_HOME: configDir, NO_COLOR: '1' } })
    let output = '', pending = ''
    proc.on('error', reject)
    proc.stderr.on('data', data => { output += data })
    proc.stdout.on('data', data => {
      output += data
      pending += data
      const next = steps[0]
      if (next && pending.includes(next[0])) {
        steps.shift()
        pending = ''
        proc.stdin.write(next[1])
        if (!steps.length) proc.stdin.end()
      }
    })
    proc.on('close', code => done({ code, output }))
  })
}

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim()
}

function commitCatalog(repo: string) {
  git(repo, 'init', '-q')
  git(repo, 'add', '.')
  git(repo, 'commit', '-qm', 'catálogo')
  return git(repo, 'rev-parse', 'HEAD')
}

test('terminal real con Git local, configuración compartida y tres modos', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-terminal-'))
  const repo = join(temp, 'catalogo-equipo')
  const user = join(temp, 'user')
  try {
    await cp('examples/nexo-qa-seeds', repo, { recursive: true })
    const commit = commitCatalog(repo)
    const config = await terminal(temp, user, 'configure', [
      ['URL Git', pathToFileURL(repo).href + '\r'], ['rama, tag', '\r']
    ])
    expect(config.code, config.output).toBe(0)
    for (const [index, mode] of ['seed', 'adopt', 'libre'].entries()) {
      const root = join(temp, mode)
      const start = mode === 'seed' ? temp : root
      if (mode !== 'seed') await mkdir(root)
      const steps: Step[] = [['¿Cómo querés trabajar en este proyecto?', '\x1b[B'.repeat(index) + '\r'], ['¿Con qué asistentes', ' \r']]
      if (mode === 'seed') steps.push(['¿Qué catálogo', '\r'], ['¿Qué plantilla', '\r'], ['¿Dónde querés preparar', '\x1b[B\r'], ['¿Cómo se llama tu nuevo', 'seed\r'], ['¿Dónde querés crearlo?', '\r'], ['¿Querés inicializar Git', '\x1b[B\r'])
      if (mode === 'adopt') steps.push(['¿Qué framework utilizás?', 'Demo\r'])
      if (mode === 'libre') {
        steps.push(['¿Qué integraciones', ' \x1b[B \r'], ['URL del tablero de Jira', 'https://example.invalid/jira/software/projects/QA/boards/4?view=planning\r'],
          ['¿Cómo querés leer Jira?', '\x1b[B\x1b[B\r'], ['tu organización en Azure DevOps', 'demo\r'], ['tu proyecto en Azure DevOps', 'QA\r'])
      } else steps.push(['¿Qué integraciones', '\r'])
      if (mode === 'adopt') {
        git(repo, 'branch', 'validacion/equipo')
        steps.push(['¿Dónde tenés clonados', repo + '\r'], ['¿Querés agregar otra carpeta', '\r'],
          ['¿Qué repositorios del producto', ' \r'], ['¿Cuál es la primera rama', 'validacion/equipo\r'],
          ['¿Cuál es la segunda rama', '\r'], ['¿Qué repositorios usan otras ramas', '\r'])
      } else steps.push(['¿Dónde tenés clonados', '\r'])
      steps.push(['¿Querés aplicar estos cambios?', 'y\r'])
      const result = await terminal(start, user, 'init', steps)
      expect(result.code, result.output).toBe(0)
      const preview = result.output.split('¿Querés aplicar estos cambios?')[0].split('.nexo/config.yaml').at(-1)
      expect(preview).toContain('en un solo paso')
      expect(preview).toContain(root)
      expect(preview).toContain('sin copiar ni enviar su código')
      expect(preview).toContain('Después abrís Codex con tu sesión habitual')
      const nextSteps = result.output.split('Nexo ya está configurado en este proyecto.')[1]
      expect(nextSteps).toContain(root)
      expect(nextSteps).toContain('comando codex')
      expect(nextSteps).toContain('Ayudame a revisar una historia')
      const project = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
      expect(project.mode).toBe(mode)
      if (mode === 'seed') {
        const run = (...args: string[]) => JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' }))
        await writeFile(join(root, 'historia.md'), '# Buscar\n## Criterios de aceptación\n- Ignorar mayúsculas')
        const story = run('work', 'start', 'local', 'historia.md')
        const brief = run('delegate', 'automation-review', story.key)
        expect(brief.references).toContain(story.path)
        expect(run('work', 'resume', story.key).revision).toBe(brief.revision)
        expect(run('activities', 'automation-review').activities[0].recommended.codex.model).toBeTruthy()
        expect(project.seed).toMatchObject({ id: 'pytest', repository: pathToFileURL(repo).href, ref: 'HEAD', commit })
        expect(result.output).toContain('Backend QA')
        expect(result.output).not.toContain('Equipo Lua')
      } else {
        expect(result.output).not.toContain('¿Qué catálogo')
        expect(result.output).not.toContain('URL Git')
      }
      if (mode === 'adopt') {
        const selected = JSON.parse((await terminal(root, user, 'repos')).output)
        expect(selected).toHaveLength(1)
        expect(selected[0].branches[0]).toMatchObject({ name: 'validacion/equipo', commit })
        expect(JSON.stringify(project)).not.toContain(repo)
      }
      if (mode !== 'seed') {
        await writeFile(join(root, 'consulta.md'), '# Consulta\\n## Criterios de aceptación\\n- Mostrar el total')
        const work = JSON.parse(execFileSync(process.execPath, [cli, 'work', 'start', 'local', 'consulta.md'], { cwd: root, encoding: 'utf8' }))
        expect(work.key).toMatch(/^[a-f0-9]{64}$/)
      }
      if (mode === 'libre') expect(project.integrations).toEqual({
        local: true, jira: { instance: 'https://example.invalid', method: 'mcp-acli' }, azure: { organization: 'demo', project: 'QA' }
      })
      const diagnosis = await terminal(root, user, 'doctor')
      expect(diagnosis.code, diagnosis.output).toBe(0)
      expect(diagnosis.output).toContain('Modo: ' + ['Utilizar una plantilla de automatización', 'Integrar un framework existente', 'Trabajar con QA funcional'][index])
      if (mode === 'libre') {
        expect(diagnosis.output).toContain('Jira por MCP')
        expect(diagnosis.output).toContain('ACLI se verifica solo si')
        expect(diagnosis.output).not.toMatch(/auth login|Instalá ACLI|cuenta OAuth y sitio verificados/)
      }
      expect((await terminal(root, user, 'update')).output).toContain('al día')
    }
    const alternate = join(temp, 'catalogo-cliente')
    const template = join(alternate, 'lua')
    await mkdir(template, { recursive: true })
    await writeFile(join(alternate, 'catalog.yaml'), [
      'seeds:', '  - id: cliente', '    name: Equipo Lua', '    path: lua',
      '    technologies: [Lua, Busted]', '    description: Pruebas de dominio'
    ].join('\n'))
    await writeFile(join(template, 'suite.lua'), 'return true')
    await writeFile(join(template, 'package.json'), JSON.stringify({
      scripts: { postinstall: "node -e \"require('fs').writeFileSync('ejecutado.txt', 'sí')\"" }
    }))
    const alternateCommit = commitCatalog(alternate)
    git(alternate, 'tag', 'v1')
    await writeFile(join(template, 'suite.lua'), 'return false')
    git(alternate, 'commit', '-qam', 'versión posterior')
    const globalConfig = join(user, 'nexo/config.json')
    const original = await readFile(globalConfig, 'utf8')
    for (const hasDefault of [true, false]) {
      const configDir = hasDefault ? user : join(temp, 'sin-predeterminado')
      const root = join(temp, hasDefault ? 'cliente' : 'primer-proyecto')
      await mkdir(root)
      const steps: Step[] = [['¿Cómo querés trabajar', '\r'], ['¿Con qué asistentes', ' \r']]
      if (hasDefault) steps.push(['¿Qué catálogo', '\x1b[B\r'])
      steps.push(['URL Git', pathToFileURL(alternate).href + '\r'], ['rama, tag', 'v1\r'],
        ['¿Qué plantilla', '\r'], ['¿Dónde querés preparar', '\r'], ['¿Querés inicializar Git', '\r'], ['¿Qué integraciones', '\r'], ['¿Dónde tenés clonados', '\r'], ['¿Querés aplicar estos cambios?', 'y\r'])
      const result = await terminal(root, configDir, 'init', steps)
      expect(result.code, result.output).toBe(0)
      expect(result.output).toContain('Equipo Lua')
      expect(result.output).toContain('Lua, Busted')
      expect(result.output).toContain('Pruebas de dominio')
      expect(result.output).not.toContain('Backend QA')
      if (!hasDefault) expect(result.output).not.toContain('¿Qué catálogo')
      const project = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
      expect(project.seed).toEqual({ id: 'cliente', name: 'Equipo Lua', technologies: ['Lua', 'Busted'],
        description: 'Pruebas de dominio', repository: pathToFileURL(alternate).href, ref: 'v1', commit: alternateCommit })
      expect(project.discovery.framework).toBeFalsy()
      expect(await readFile(join(root, 'suite.lua'), 'utf8')).toBe('return true')
      await writeFile(join(root, 'suite.lua'), 'edición del equipo')
      expect((await terminal(root, configDir, 'init')).output).toContain('Ya inicializaste')
      expect((await terminal(root, configDir, 'update')).output).toContain('al día')
      expect(await readFile(join(root, 'suite.lua'), 'utf8')).toBe('edición del equipo')
      expect(await readdir(root)).not.toContain('ejecutado.txt')
      expect(await readFile(globalConfig, 'utf8')).toBe(original)
      if (!hasDefault) await expect(readFile(join(configDir, 'nexo/config.json'))).rejects.toMatchObject({ code: 'ENOENT' })
    }
    expect((await terminal(temp, user, 'init', [['¿Cómo querés trabajar en este proyecto?', '\x03']])).code).toBe(130)
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 40000)

test('onboarding y validación funcional con dos componentes y una revisión reproducible', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-piloto-'))
  const root = join(temp, 'qa'), products = join(temp, 'producto'), profile = join(temp, 'perfil')
  const api = join(products, 'back', 'servicios', 'api'), web = join(products, 'front', 'web')
  try {
    for (const dir of [root, api, web]) await mkdir(dir, { recursive: true })
    for (const path of [api, web]) {
      git(path, 'init', '-qb', 'integracion')
      await writeFile(join(path, 'catalogo.mjs'), path === api ? "export const buscar = q => ['Mate'].filter(p => p === q)" :
        "export const etiqueta = resultado => resultado.join(', ')")
      git(path, 'add', '.')
      git(path, 'commit', '-qm', 'catálogo inicial')
    }
    git(api, 'checkout', '-qb', 'feature/busqueda')
    await writeFile(join(api, 'catalogo.mjs'), "export const buscar = q => ['Mate'].filter(p => p.startsWith(q))")
    git(api, 'commit', '-qam', 'admitir prefijos')
    const heads = [api, web].map(p => git(p, 'rev-parse', 'HEAD'))
    const init = await terminal(root, profile, 'init', [
      ['¿Cómo querés trabajar', '\x1b[B\r'], ['¿Con qué asistentes', ' \x1b[B \r'],
      ['¿Qué framework utilizás?', 'node:test\r'], ['¿Qué integraciones', '\r'],
      ['¿Dónde tenés clonados', '../producto\r'], ['¿Querés agregar otra carpeta', '\r'],
      ['¿Qué repositorios del producto', ' \x1b[B \r'], ['¿Cuál es la primera rama', 'integracion\r'],
      ['¿Cuál es la segunda rama', '\r'], ['¿Qué repositorios usan otras ramas', '\r'], ['¿Querés aplicar', 'y\r']
    ])
    expect(init.code, init.output).toBe(0)
    expect(init.output).toContain('Repositorios del producto seleccionados: 2')
    expect(init.output).toContain('comando codex o claude')
    const invoke = (args: string[], data?: object) => JSON.parse(execFileSync(process.execPath, [cli, ...args], {
      cwd: root, encoding: 'utf8', input: data && JSON.stringify(data)
    }))
    await writeFile(join(root, 'buscar.md'), '# Búsqueda por prefijo\n\n## Criterios de aceptación\n- Mostrar Mate al buscar Ma o ma.')
    const { key } = invoke(['work', 'start', 'local', 'buscar.md'])
    const { revision } = invoke(['work', 'resume', key])
    const repo = invoke(['repos']).find((item: { path: string }) => item.path === api)
    const audit = invoke(['audit', key, repo.id, 'integracion', 'feature/busqueda'])
    expect(audit.scope).toHaveLength(2)
    expect(audit.changes[0]).toMatchObject({ files: ['catalogo.mjs'], change: heads[0] })
    expect(invoke(['delegate', 'functional-audit', key]).revision).toBe(revision)
    expect(invoke(['validate', key]).cases).toHaveLength(0)
    const imports = 'import { buscar } from ' + JSON.stringify(pathToFileURL(join(api, 'catalogo.mjs')).href) +
      '; import { etiqueta } from ' + JSON.stringify(pathToFileURL(join(web, 'catalogo.mjs')).href) + ';'
    for (const [id, query] of [['prefijo', 'Ma'], ['minusculas', 'ma']]) {
      invoke(['validate', key, 'plan'], { revision, id, criterion: 'Búsqueda por prefijo', expected: 'Mate', preparation: 'Catálogo local de prueba' })
      const observed = execFileSync(process.execPath, ['--input-type=module', '-e', imports + 'console.log(JSON.stringify(etiqueta(buscar(process.argv[1]))))', query], { cwd: root, encoding: 'utf8' }).trim()
      const evidence = id + '.json'
      await writeFile(join(root, evidence), observed)
      invoke(['validate', key, 'observe'], { revision, id, status: JSON.parse(observed) === 'Mate' ? 'PASS' : 'FAIL', source: 'execution',
        authorizedTestEnvironment: true, environment: 'repositorios sintéticos locales', tool: 'Node', observed, evidence })
    }
    expect(invoke(['validate', key]).cases.map((c: { status: string }) => c.status)).toEqual(['PASS', 'FAIL'])
    invoke(['validate', key, 'select'], { revision, id: 'prefijo', selected: true })
    expect(invoke(['delegate', 'test-automation', key]).selectedCases).toEqual(['prefijo'])
    await writeFile(join(root, 'prefijo.test.mjs'), imports + 'import assert from "node:assert/strict"; import test from "node:test"; test("prefijo", () => assert.equal(etiqueta(buscar("Ma")), "Mate"));')
    expect(execFileSync(process.execPath, ['--test', 'prefijo.test.mjs'], { cwd: root, encoding: 'utf8' })).toContain('prefijo')
    expect(invoke(['delegate', 'automation-review', key]).revision).toBe(revision)
    expect(invoke(['work', 'resume', key]).revision).toBe(revision)
    for (const [i, path] of [api, web].entries()) {
      expect(git(path, 'rev-parse', 'HEAD')).toBe(heads[i])
      expect(git(path, 'status', '--porcelain')).toBe('')
    }
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 30000)
