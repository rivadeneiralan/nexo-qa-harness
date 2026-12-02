import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'

const cli = [...(process.env.NEXO_TEST_REAL_ENGRAM ? [] : ['--require', resolve('tests/fixtures/engram.cjs')]), process.env.NEXO_TEST_CLI || resolve('dist/cli.js')]
async function wizard(root: string, command: string, steps: [string, string][]) {
  await new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, [...cli, command], { cwd: root, timeout: 20000, windowsHide: true,
      env: {...process.env, APPDATA:root, XDG_CONFIG_HOME:root} })
    let output = ''
    child.on('error', fail)
    child.stdout.on('data', data => {
      output += data
      if (steps.length && output.includes(steps[0][0])) {
        child.stdin.write(steps.shift()![1])
        output = ''
        if (!steps.length) child.stdin.end()
      }
    })
    child.stderr.on('data', s => { output += s })
    child.on('close', code => code === 0 && !steps.length ? done() : fail(new Error(command + ' · ' + output + ' · ' + steps[0]?.[0])))
  })
}

test.each(['adopt', 'seed', 'libre'])('%s instalado audita QA-123 entre catálogo y pantalla y retoma sus resultados', async mode => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-piloto-'))
  const root = join(temp, 'qa')
  const clones = join(temp, 'clones')
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const command = (args: string[], data?: unknown) => execFileSync(process.execPath, [...cli, ...args], { cwd: root, input: data === undefined ? '' : JSON.stringify(data), stdio: ['pipe', 'pipe', 'pipe'], encoding: 'utf8' }).trim()
  const json = (args: string[], data?: unknown) => JSON.parse(command(args, data))
  const key = 'QA-123', site = 'https://piloto.example'
  try {
    await mkdir(join(root, '.agents/skills/test-design'), { recursive: true })
    const catalog = join(temp, 'plantillas')
    const framework = mode === 'seed' ? join(catalog, 'node') : root
    await mkdir(join(framework, 'tests/helpers'), { recursive: true })
    await mkdir(clones)
    await writeFile(join(root, '.agents/skills/test-design/SKILL.md'), 'Skill propia')
    await writeFile(join(framework, 'package.json'), JSON.stringify({ scripts: { 'test:catalogo': 'node --env-file=.env tests/reporter.mjs' } }))
    await writeFile(join(framework, '.env.example'), 'QA_CATALOGO=\nQA_TOKEN=\n')
    await writeFile(join(framework, '.gitignore'), '/.env\n')
    if (mode === 'seed') {
      await writeFile(join(catalog, 'catalog.yaml'), 'seeds: [{id: node, name: Catálogo local, path: node}]')
    }
    await writeFile(join(framework, 'tests/helpers/catalog-client.mjs'), "import {readFileSync} from 'node:fs'; export function price() { if (!process.env.QA_TOKEN || !process.env.QA_CATALOGO) throw Error('Falta conexión'); return JSON.parse(readFileSync(process.env.QA_CATALOGO)).price; }")
    const bases: Record<string, string> = {}
    for (const name of ['api', 'web']) {
      git(temp, 'init', '-qb', 'qa', name)
      const remote = join(temp, name)
      await writeFile(join(remote, 'contract.json'), name === 'api' ? '{"price":10}' : '{"field":"price"}')
      git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'base')
      bases[name] = git(remote, 'rev-parse', 'HEAD')
      git(clones, 'clone', '-q', remote, name)
      await writeFile(join(remote, 'contract.json'), name === 'api' ? '{"price":12}' : '{"field":"amount"}')
      git(remote, 'commit', '-qam', key + ' cambia contrato')
    }
    const modeSteps: [string, string][] = []
    if (mode === 'seed') {
      git(catalog, 'init', '-q'); git(catalog, 'add', '.'); git(catalog, 'commit', '-qm', 'Plantilla QA')
      modeSteps.push(['URL Git', pathToFileURL(catalog).href + '\r'], ['rama, tag', '\r'], ['¿Qué plantilla', '\r'],
        ['¿Dónde querés preparar', '\r'], ['¿Querés inicializar Git', '\r'])
    } else if (mode === 'adopt') modeSteps.push(['¿Qué framework', 'Node\r'])
    await wizard(root, 'init', [
      ['¿Cómo querés trabajar', '\x1b[B'.repeat(['seed', 'adopt', 'libre'].indexOf(mode)) + '\r'], ['¿Con qué asistentes', ' \x1b[B \r'], ...modeSteps,
      ['¿Qué integraciones', ' \r'], ['URL del tablero', site + '\r'], ['¿Cómo querés leer', '\r'],
      ['¿Dónde tenés clonados', clones + '\r'], ['¿Querés agregar otra', '\r'], ['¿Querés aplicar', 'y\r']
    ])
    git(root, 'init', '-q')
    const initial = JSON.parse(await readFile(join(root, '.nexo/local/capabilities.json'), 'utf8'))
    expect(initial.configuration.loaders).toEqual(['.env'])
    expect(initial.configuration.missing).toContain('QA_TOKEN')
    await writeFile(join(root, '.env'), '# Sesión local\r\nQA_TOKEN=fixture-reservada')
    await wizard(root, 'setup', [['¿Qué querés cambiar', '\x1b[B'.repeat(4) + ' \r'], ['¿Qué ambiente de pruebas', 'local\r'],
    ['¿Qué operaciones', 'Lectura de catálogo y pantalla local\r'], ['¿En qué horario', '\r'], ['¿Qué ambiente de pruebas', '\r'], ['¿Querés guardar', 'y\r']])
    expect(command(['update'])).toContain('al día')
    expect(await readFile(join(root, '.agents/skills/test-design/SKILL.md'), 'utf8')).toBe('Skill propia')
    expect(command(['doctor'])).toContain('Contexto pendiente')
    expect(json(['capabilities']).configuration.missing).toContain('QA_CATALOGO')
    const para = (text: string) => ({ type: 'paragraph', content: [{ text }] })
    const issue = {
      key, self: site + '/rest/api/3/issue/123', fields: {
        summary: 'Mostrar precio', status: { name: 'En QA' }, description: {
          type: 'doc', content: [
            { type: 'heading', attrs: { level: 2 }, content: [{ text: 'Criterios de aceptación' }] }, { type: 'bulletList', content: [{ type: 'listItem', content: [para('Mostrar el precio vigente de catálogo.')] }] }]
        }
      }
    }
    const saved = json(['work', 'start', key], issue)
    expect(saved.discovery.status).toBe('inicial')
    await writeFile(join(root, '.nexo/context/project.md'), 'Catálogo y pantalla de precios. Fuente: QA del piloto.')
    await writeFile(join(root, '.nexo/context/testing.md'), 'Node. tests/helpers/catalog-client.mjs lee el catálogo local.')
    command(['capabilities', 'confirm'])
    expect(command(['doctor'])).toContain('Contexto confirmado')
    const { revision, discovery } = json(['work', 'resume', key])
    expect(discovery).toMatchObject({ status: 'vigente', changed: [] })
    const criterion = JSON.parse(await readFile(join(root, saved.path), 'utf8')).story.criterionIds[0]
    const event = (id: string, kind: string, state: string, detail: string, next: string) => json(['work', 'record', key], { id, kind, state, detail, next, revision, source: 'QA del piloto' })
    event('precio', 'pregunta', 'abierta', '¿Qué precio corresponde?', 'Consultar al QA')
    event('precio', 'pregunta', 'resuelta', 'El QA confirmó 12 en la fixture vigente.', 'Diseñar casos')
    event('clon-extra', 'bloqueo', 'abierto', 'Falta confirmar un consumidor.', 'Confirmar componente')
    for (const [id, layer] of [['C1', 'api'], ['C2', 'frontend'], ['C3', 'frontend']]) json(['validate', key, 'design'], {
      revision, id, layer, criterion, technique: 'Equivalencia', steps: ['Consultar precio'], data: 'Catálogo sintético', expected: '12'
    })
    const clonesKnown = json(['repos','inventory']).clones as {id:string;path:string}[]
    const confirmPlan = (args:string[], data?:object) => {
      const plan=json(args,data)
      return json([...args,'--apply',plan.confirmation],data)
    }
    confirmPlan(['repos','configure','--stdin'],{order:['refs/remotes/origin/qa']})
    confirmPlan(['repos','map','--stdin'],{share:true,components:clonesKnown.map(c=>({id:basename(c.path),role:basename(c.path)==='api'?'backend':'frontend',sources:['contract.json']})),
      bindings:Object.fromEntries(clonesKnown.map(c=>[basename(c.path),c.id])),relations:[{from:'web',to:'api',source:'contract.json'}]})
    expect(json(['audit',key]).scope).toHaveLength(0)
    expect(confirmPlan(['repos','fetch','--all']).results.every((r:{sha?:string})=>!!r.sha)).toBe(true)
    const scope = json(['audit', key]).scope
    expect(scope).toHaveLength(2)
    for (const repo of scope) {
      const name = basename(repo.path)
      expect(repo.freshness.status).toBe('fetch verificado')
      const sync = {revision:repo.freshness.sha}
      const changes = json(['audit', key, repo.repo, bases[name], repo.ref]).changes[0]
      expect(git(repo.path,'rev-parse','HEAD')).toBe(bases[name])
      expect(changes.files).toEqual(['contract.json'])
      expect(sync.revision).toBe(git(join(temp, name), 'rev-parse', 'HEAD'))
    }
    const productIds = scope.map((repo: { repo: string }) => repo.repo)
    for (const id of productIds) expect(json(['capabilities', 'repo', id, 'track', 'contract.json']).discovery.status).toBe('inicial')
    command(['capabilities', 'confirm', ...productIds])
    expect(json(['work', 'resume', key]).discovery.changed).toEqual([])
    const api = join(temp, 'api/contract.json'), web = join(temp, 'web/contract.json')
    const field = JSON.parse(await readFile(web, 'utf8')).field
    expect(JSON.parse(await readFile(api, 'utf8'))).not.toHaveProperty(field)
    command(['audit', key, 'finding'], {
      revision, id: 'conclusion', kind: 'criterio', criterion, conclusion: 'No cumple',
      detail: 'La pantalla consulta amount y el catálogo entrega price.', source: 'web/contract.json y api/contract.json'
    })
    event('cliente', 'bloqueo', 'abierto', 'Falta QA_CATALOGO.', 'Configurar la conexión local')
    const preflight = { id: 'C1', revision, environment: 'local', authorizedTestEnvironment: true, scopeConfirmed: true, available: true,
      requiredVariables: ['QA_TOKEN', 'QA_CATALOGO'] }
    for (let attempt = 0; attempt < 2; attempt++)
      expect(() => json(['validate', key, 'preflight'], preflight)).toThrow('Falta configurar QA_CATALOGO en .env')
    const prepared = await readFile(join(root, '.env'), 'utf8')
    expect(prepared).toBe('# Sesión local\r\nQA_TOKEN=fixture-reservada\r\nQA_CATALOGO=\r\n')
    expect(git(root, 'check-ignore', '.env')).toBe('.env')
    await writeFile(join(root, '.env'), prepared.replace('QA_CATALOGO=', 'QA_CATALOGO=' + JSON.stringify(api.replaceAll('\\', '/'))))
    expect(() => json(['validate', key, 'preflight'], { ...preflight, accessState: 'denegado' })).toThrow('denegado')
    expect(json(['capabilities']).configuration.missing).toEqual([])
    event('cliente', 'bloqueo', 'resuelto', 'Cliente disponible.', 'Ejecutar C1 y C2')
    const environment = 'local'
    await writeFile(join(root, 'tests/reporter.mjs'), "import {price} from './helpers/catalog-client.mjs'; import {readFileSync} from 'node:fs'; const displayed=JSON.parse(readFileSync(process.env.QA_CATALOGO))[JSON.parse(readFileSync(process.argv[2])).field]; console.log(JSON.stringify([price(),displayed].map((value,i)=>({id:'C'+(i+1),status:value===12?'PASS':'FAIL',observed:String(value),evidence:'reporter local '+i}))));")
    for (const id of ['C1', 'C2']) json(['validate', key, 'preflight'], { id, revision, environment, available: true, authorizedTestEnvironment: true, scopeConfirmed: true })
    const rows = JSON.parse(execFileSync(process.execPath, ['--env-file=.env', 'tests/reporter.mjs', web], { cwd: root, encoding: 'utf8' }))
    expect(rows.map((r: { status: string }) => r.status)).toEqual(['PASS', 'FAIL'])
    expect(json(['validate', key, 'preflight'], { ...preflight, accessState: 'verificado' }).access).toBe('verificado')
    const change = json(['work', 'resume', key]).discovery
    expect(change).toMatchObject({ status: 'revisión parcial', changed: [{ scope: 'qa', path: 'tests/reporter.mjs' }] })
    command(['capabilities', 'confirm'])
    expect(json(['work', 'resume', key]).discovery.status).toBe('vigente')
    json(['validate', key, 'import'], { revision, environment, tool: 'reporter del equipo', source: 'execution', authorizedTestEnvironment: true, cases: rows })
    const report = command(['audit', key, 'summary'])
    for (const text of ['No cumple', 'C1 · PASS', 'C2 · FAIL', 'Pendientes · C3', 'Chrome', 'borrador']) expect(report).toContain(text)
    expect(report).not.toContain('fixture-reservada')
    issue.fields.status.name = 'Cerrada'
    json(['work', 'start', key], issue)
    expect(json(['work', 'resume', key]).caseStates.map((c: { state: string }) => c.state)).toEqual(['PASS', 'FAIL', 'pendiente'])
    if (process.env.NEXO_TEST_CHROME) {
      json(['validate', key, 'preflight'], { id: 'C3', revision, environment, available: true, authorizedTestEnvironment: true, scopeConfirmed: true })
      const html = join(root, 'precio.html')
      await writeFile(html, '<output id="precio"></output><script>document.querySelector("output").textContent = ' +
        JSON.stringify(JSON.parse(await readFile(api, 'utf8'))) + '[' + JSON.stringify(field) + '] ?? "sin precio"</script>')
      const dom = execFileSync(process.env.NEXO_TEST_CHROME, ['--headless', '--disable-background-networking', '--no-first-run',
        '--user-data-dir=' + join(temp, 'chrome'), '--dump-dom', pathToFileURL(html).href], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] })
      const visible = /<output id="precio">([^<]*)<\/output>/.exec(dom)?.[1]
      expect(visible).toBe('sin precio')
      json(['validate', key, 'observe'], {
        revision, id: 'C3', tool: 'Chrome headless', environment, source: 'execution', authorizedTestEnvironment: true,
        status: visible === '12' ? 'PASS' : 'FAIL', observed: visible, evidence: 'precio.html#precio'
      })
      expect(command(['audit', key, 'summary'])).toContain('C3 · FAIL')
    }
    issue.fields.summary = 'Cambió la regla de precio'
    json(['work', 'start', key], issue)
    expect(json(['validate', key]).previous).toBe(3)
    await writeFile(join(clones,'api/contract.json'), '{"price":14}')
    const nextIssue = { ...issue, key: 'QA-124' }
    expect(json(['work', 'start', 'QA-124'], nextIssue).discovery.changed).toEqual([])
    expect(json(['work', 'resume', key]).discovery.changed).toEqual([{ scope: scope.find((r: { path: string }) => basename(r.path) === 'api').repo, path: 'contract.json' }])
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 90000)

test('Seed sin login conserva la matriz durante la autenticación directa del QA', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-seed-web-'))
  const root = join(temp, 'project')
  const catalog = join(temp, 'catalog')
  const key = 'QA-40'
  const session = 'nexo_fixture_session=solo-local'
  const server = createServer((request, response) => {
    response.setHeader('Content-Type','text/html; charset=utf-8')
    if (request.url === '/login-sintetico') {
      response.setHeader('Set-Cookie', session + '; HttpOnly; Path=/; Max-Age=60')
      response.end('Acceso de prueba confirmado')
    } else if (request.headers.cookie === session) response.end('<output>Precio 12</output>')
    else { response.statusCode = 403; response.end('Requiere acceso de prueba') }
  })
  const run = (args: string[], input?: unknown) => execFileSync(process.execPath, [...cli,...args], {
    cwd:root,encoding:'utf8',env: { ...process.env, BASE_URL: undefined },input: input === undefined ? '' : JSON.stringify(input),stdio:['pipe','pipe','pipe']
  }).trim()
  const web = async (url: string) => (await promisify(execFile)(process.env.NEXO_TEST_CHROME!,
    ['--headless','--disable-background-networking','--no-first-run','--user-data-dir='+join(temp,'browser'),'--dump-dom',url],
    { encoding:'utf8',timeout:20000,windowsHide:true })).stdout
  try {
    await mkdir(root)
    await mkdir(join(catalog,'node'),{recursive:true})
    await writeFile(join(catalog,'catalog.yaml'),'seeds: [{id: node, name: Node QA, path: node}]')
    await writeFile(join(catalog,'node/precio.mjs'),'console.log(12)')
    const git = (...args:string[]) => execFileSync('git',['-c','user.name=QA','-c','user.email=qa@example.invalid',...args],{cwd:catalog})
    git('init','-q'); git('add','.'); git('commit','-qm','Semilla funcional')
    await wizard(root,'init',[
      ['¿Cómo querés trabajar','\r'],['¿Con qué asistentes',' \r'],['URL Git',pathToFileURL(catalog).href+'\r'],['rama, tag','\r'],
      ['¿Qué plantilla','\r'],['¿Dónde querés preparar','\r'],['¿Querés inicializar Git','\r'],['¿Qué integraciones','\r'],['¿Dónde tenés clonados','\r'],['¿Querés aplicar','y\r']
    ])
    await writeFile(join(root,key+'.md'),'# Consulta de precio\n## Criterios de aceptación\n- El precio es 12.')
    run(['work','start',key])
    const {revision} = JSON.parse(run(['work','resume',key]))
    for (const id of ['API','WEB']) run(['validate',key,'plan'],{revision,id,criterion:'Precio',expected:'12'})
    const base={revision,id:'WEB',environment:'local',authorizedTestEnvironment:true,scopeConfirmed:true,available:true,channel:'browser'}
    const check=(extra:object)=>run(['validate',key,'preflight'],{...base,...extra})
    expect(()=>check({})).toThrow('URL')
    expect(()=>check({configurationNeed:'web-url'})).toThrow('BASE_URL en .nexo/local/.env')
    expect(await readFile(join(root,'.nexo/local/.env'),'utf8')).toBe('BASE_URL=\n')
    run(['validate',key,'block'],{revision,id:'WEB',reason:'Falta URL y acceso al catálogo'})
    const observed=execFileSync(process.execPath,['precio.mjs'],{cwd:root,encoding:'utf8'}).trim()
    expect(observed).toBe('12')
    run(['validate',key,'observe'],{...base,id:'API',status:'PASS',source:'execution',tool:'Node',observed,evidence:'precio.mjs'})
    await new Promise<void>(done=>server.listen(0,'127.0.0.1',done))
    const address=server.address()
    if(!address || typeof address==='string') throw new Error('Falta puerto de la fixture.')
    const url='http://127.0.0.1:'+address.port
    expect(()=>check({url})).toThrow('conectividad')
    expect(()=>check({url,connected:true})).toThrow('iniciar sesión')
    expect(()=>check({url,connected:true,loginRequired:true})).toThrow('directamente en el navegador')
    expect((await fetch(url)).status).toBe(403)
    let readCatalog: () => Promise<string>
    if (process.env.NEXO_TEST_CHROME) {
      expect(await web(url+'/login-sintetico')).toContain('Acceso de prueba confirmado')
      readCatalog = () => web(url)
    } else {
      const login=await fetch(url+'/login-sintetico')
      const cookie=login.headers.get('set-cookie')!.split(';')[0]
      readCatalog = async () => (await fetch(url,{headers:{cookie}})).text()
    }
    await writeFile(join(root,'.nexo/local/.env'),'BASE_URL='+url+'\n')
    const access={configurationNeed:'web-url',connected:true,loginRequired:true,sessionReady:true,roleRequired:true}
    expect(()=>check(access)).toThrow('rol')
    check({...access,roleConfirmed:true})
    expect(await readCatalog()).toContain('<output>Precio 12</output>')
    run(['validate',key,'observe'],{...base,status:'PASS',source:'execution',tool:process.env.NEXO_TEST_CHROME?'Chrome':'Cliente HTTP de prueba',
      observed:'Precio 12',evidence:'Catálogo de la fixture'})
    const result=JSON.parse(run(['validate',key]))
    expect(result.cases.map((c:{status:string})=>c.status)).toEqual(['PASS','PASS'])
    expect(result.cases[1].attempts.map((a:{status:string})=>a.status)).toEqual(['bloqueado','PASS'])
    expect(JSON.stringify(result)).not.toContain(session)
  } finally {
    if(server.listening) await new Promise<void>(done=>server.close(()=>done()))
    await rm(temp,{recursive:true,force:true})
  }
},90000)
