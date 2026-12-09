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

// Valida la ubicación de la plantilla antes de crear el proyecto.
export async function chooseDestination(cwd: string, ui: Wizard = terminalWizard) {
  const location = await ui.select({ message: '¿Dónde querés preparar la plantilla?', options: [
    { value: 'current', label: 'Utilizar la carpeta actual' }, { value: 'new', label: 'Crear un proyecto nuevo' }
  ] })
  let root = await realpath(cwd)
  if (location === 'new') {
    const name = await ui.text({ message: '¿Cómo se llama tu nuevo proyecto de automatización?' })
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
  const git = !repository && await ui.select({ message: '¿Querés inicializar Git en el proyecto?', options: [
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

// Si la plantilla creó otra carpeta, indicá dónde abrir el asistente.
export function gettingStarted(assistants: readonly Host[], newRoot?: string) {
  const assistant = assistants.includes('codex') ? 'Codex' : 'Claude Code'
  const location = newRoot ? 'la carpeta «' + newRoot + '»' : 'este repositorio'
  return 'Abrí ' + assistant + ' en ' + location + ' y pedile «auditá QA-123».'
}
