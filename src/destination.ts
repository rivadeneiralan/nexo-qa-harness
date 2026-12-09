import { execFileSync } from 'node:child_process'
import { mkdir, realpath, rm, rmdir, stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import type { Host } from './hosts.js'
import { terminalWizard, type Wizard } from './wizard.js'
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

// Comparte la selección de destino sin exigir Git ni un framework en QA funcional.
export async function chooseDestination(cwd: string, ui: Wizard = terminalWizard, mode: 'seed' | 'libre' = 'seed') {
  const functional = mode === 'libre'
  if (functional) ui.note([
    'No necesitás un repositorio de QA ni un framework de automatización.',
    'Te recomendamos una carpeta por producto. Nexo guardará ahí las historias, casos, hallazgos, resultados y avances de forma local en .nexo/.',
    'Abrí siempre el asistente desde esa misma carpeta para retomar tus historias, aunque cierres el chat. Conservá la carpeta para no perder el historial local; Engram guarda el conocimiento aprobado por separado.'
  ].join('\n'))
  const options = [
    { value: 'current', label: 'Utilizar la carpeta actual', ...(functional ? { hint: cwd } : {}) },
    ...(functional ? [{ value: 'existing', label: 'Elegir una carpeta existente' }] : []),
    { value: 'new', label: functional ? 'Crear una carpeta de trabajo nueva' : 'Crear un proyecto nuevo', ...(functional ? { hint: 'Se crea cuando confirmes la configuración.' } : {}) }
  ]
  const location = await ui.select({ message: functional ? '¿Dónde querés guardar tu trabajo de QA funcional?' : '¿Dónde querés preparar la plantilla?', options })
  let root = await realpath(cwd)
  if (location === 'existing') {
    const folder = await ui.text({ message: '¿Qué carpeta querés utilizar?', defaultValue: '.', browseFolders: true })
    root = await realpath(resolve(root, folder)).catch(() => { throw new Error('Elegí una carpeta existente para trabajar.') })
    if (!(await stat(root)).isDirectory()) throw new Error('Elegí una carpeta existente para trabajar.')
  }
  if (location === 'new') {
    const name = await ui.text({ message: functional ? '¿Cómo se llama tu proyecto de QA funcional?' : '¿Cómo se llama tu nuevo proyecto de automatización?' })
    if (pathParts(name).length !== 1 || name.trim() !== name || name.startsWith('.')) throw new Error('Indicá un nombre de carpeta válido.')
    const folder = await ui.text({ message: '¿Dónde querés crearlo?', defaultValue: '.', browseFolders: true })
    const parent = await realpath(resolve(root, folder)).catch(() => { throw new Error('Elegí una carpeta existente para crear el proyecto.') })
    await checkParent(parent)
    root = join(parent, name)
    if (await statIfPresent(root)) throw new Error('La carpeta del proyecto ya existe. Elegí otro nombre.')
  }
  const repository = await insideGit(root)
  if (repository === 'metadata') throw new Error('Elegí la carpeta de trabajo del proyecto. Esta ruta contiene los archivos internos de Git.')
  ui.note('Destino del proyecto: ' + root)
  const git = !functional && !repository && await ui.select({ message: '¿Querés inicializar Git en el proyecto?', options: [
    { value: 'current', label: 'Continuar sin Git' }, { value: 'git', label: 'Inicializar un repositorio local' }
  ] }) === 'git'
  return { root, create: location === 'new', git }
}

// Crea el destino confirmado y revierte la carpeta y el Git nuevos si falla la instalación.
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

// Ajusta el nombre solo en manifests privados cuyo formato se reconoce.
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

// Indica dónde abrir el asistente cuando elegimos un destino de trabajo.
export function gettingStarted(assistants: readonly Host[], newRoot?: string) {
  const assistant = assistants.includes('codex') ? 'Codex' : 'Claude Code'
  const location = newRoot ? 'la carpeta «' + newRoot + '»' : 'este repositorio'
  return 'Abrí ' + assistant + ' en ' + location + ' y pedile «auditá QA-123».'
}
