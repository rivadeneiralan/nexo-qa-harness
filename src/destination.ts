import { execFileSync } from 'node:child_process'
import { mkdir, realpath, rm, rmdir, stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { select, text } from '@clack/prompts'
import { answer } from './ui.js'
import { pathParts, statIfPresent, type Files } from './install.js'

async function insideGit(folder: string) {
  for (let dir = folder; ; dir = dirname(dir)) {
    if (basename(dir).toLowerCase() === '.git' ||
        await statIfPresent(join(dir, 'HEAD')) && await statIfPresent(join(dir, 'objects'))) return 'metadata'
    if (await statIfPresent(join(dir, '.git'))) return 'worktree'
    if (dirname(dir) === dir) return
  }
}

async function checkParent(parent: string) {
  if (await realpath(parent) !== parent || !(await stat(parent)).isDirectory())
    throw new Error('Elegí una carpeta existente para crear el proyecto.')
  if (await insideGit(parent)) throw new Error('Elegí una carpeta fuera del repositorio para crear el proyecto independiente.')
}

export async function chooseDestination(cwd: string) {
  const location = answer(await select({ message: '¿Dónde querés preparar la plantilla?', options: [
    { value: 'current', label: 'Utilizar la carpeta actual' }, { value: 'new', label: 'Crear un proyecto nuevo' }
  ] }))
  let root = await realpath(cwd)
  if (location === 'new') {
    const name = answer(await text({ message: '¿Cómo se llama tu nuevo proyecto de automatización?' }))
    if (pathParts(name).length !== 1 || name.trim() !== name || name.startsWith('.')) throw new Error('Indicá un nombre de carpeta válido.')
    const folder = answer(await text({ message: '¿Dónde querés crearlo?', defaultValue: '.' }))
    const parent = await realpath(resolve(root, folder)).catch(() => { throw new Error('Elegí una carpeta existente para crear el proyecto.') })
    await checkParent(parent)
    root = join(parent, name)
    if (await statIfPresent(root)) throw new Error('La carpeta del proyecto ya existe. Elegí otro nombre.')
  }
  const repository = await insideGit(root)
  if (repository === 'metadata') throw new Error('Elegí la carpeta de trabajo del proyecto. Esta ruta contiene los archivos internos de Git.')
  console.log('Destino del proyecto: ' + root)
  const git = !repository && answer(await select({ message: '¿Querés inicializar Git en el proyecto?', options: [
    { value: 'skip', label: 'Continuar sin Git' }, { value: 'git', label: 'Inicializar un repositorio local' }
  ] })) === 'git'
  return { root, create: location === 'new', git }
}

export async function installAt(destination: Awaited<ReturnType<typeof chooseDestination>>, install: () => Promise<void>) {
  const { root, create, git } = destination
  if (create) {
    await checkParent(dirname(root))
    await mkdir(root)
  }
  const metadata = join(root, '.git')
  let createdGit = false
  try {
    if (git) {
      if (await insideGit(root)) throw new Error('El destino ya pertenece a un repositorio. Revisá la ubicación.')
      await mkdir(metadata)
      createdGit = true
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('GIT_')))
      execFileSync('git', ['init', '--quiet', '--template=', '.'], { cwd: root, env, windowsHide: true })
    }
    await install()
  } catch (err) {
    if (createdGit) await rm(metadata, { recursive: true, force: true })
    if (create) await rmdir(root)
    throw err
  }
}

export function namePackage(files: Files, name: string) {
  if (!/^[a-z0-9][a-z0-9._-]{0,213}$/.test(name)) return
  try {
    const pkg = JSON.parse(String(files.get('package.json')))
    if (!pkg.private || typeof pkg.name !== 'string' || pkg.workspaces || pkg.exports || pkg.imports) return
    const lock = files.has('package-lock.json') ? JSON.parse(String(files.get('package-lock.json'))) : undefined
    if (lock && (lock.name !== pkg.name || lock.packages?.['']?.name !== pkg.name)) return
    pkg.name = name
    files.set('package.json', JSON.stringify(pkg, null, 2) + '\n')
    if (lock) {
      lock.name = lock.packages[''].name = name
      files.set('package-lock.json', JSON.stringify(lock, null, 2) + '\n')
    }
  } catch { /* Conservá los manifests que no reconozcamos. */ }
}

export function gettingStarted(root: string, assistants: string[], template?: Files) {
  const windows = process.platform === 'win32'
  const quoted = "'" + root.replaceAll("'", windows ? "''" : "'\\''") + "'"
  const steps = [(windows ? 'Set-Location -LiteralPath ' : 'cd ') + quoted]
  if (template?.has('package-lock.json')) {
    steps.push('npm ci')
    let testScript
    try { testScript = JSON.parse(String(template.get('package.json'))).scripts?.test } catch { /* El catálogo puede usar otro formato. */ }
    steps.push(typeof testScript === 'string' ? 'npm test' : 'Consultá los scripts del framework con npm run.')
  }
  else if (template?.has('pytest.ini') && template.has('requirements.txt')) steps.push('python -m pip install -r requirements.txt', 'python -m pytest')
  else if (template) steps.push('Consultá las instrucciones de instalación y ejecución de la plantilla.')
  steps.push('Podés compartir las convenciones confirmadas en .nexo/context/. Conservá locales los .env, la memoria y los perfiles personales. Revisá sus exclusiones de Git.', 'Abrí tu asistente desde esa carpeta con el comando ' + assistants.join(' o ') + '.',
    'Para iniciar el relevamiento y la primera auditoría, pedile «Auditar QA-123» con tu clave o «Ayudame a revisar una historia local».')
  return steps.join('\n')
}
