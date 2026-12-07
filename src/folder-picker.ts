import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { repoFolder, wslShare } from './wsl.js'

const execute = promisify(execFile)
const title = 'Elegí la carpeta de repositorios'
const macDialog = `try
  return POSIX path of (choose folder with prompt "${title}")
on error number -128
  return ""
end try`

// El navegador necesita la ruta absoluta para vincular el clon. Solo el diálogo nativo la entrega.
export async function pickFolder(signal: AbortSignal): Promise<string | null> {
  async function run(program: string, args: string[], env = process.env) {
    const { stdout } = await execute(program, args, { signal, env, windowsHide: true, encoding: 'utf8' })
    return stdout.replace(/\r?\n$/, '')
  }

  async function windowsFolder(program: string) {
    const script = await readFile(new URL('../resources/windows-folder-picker.ps1', import.meta.url), 'utf8')
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    return run(program, ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded])
  }

  let path: string
  if (process.platform === 'win32') {
    path = await windowsFolder(join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'))
  } else if (process.platform === 'darwin') {
    path = await run('/usr/bin/osascript', ['-e', macDialog])
  } else {
    const dialogs = [
      { program: 'zenity', args: ['--file-selection', '--directory', '--title=' + title] },
      { program: 'kdialog', args: ['--title', title, '--getexistingdirectory', process.cwd()] }
    ]
    if (process.env.XDG_CURRENT_DESKTOP?.toUpperCase().includes('KDE')) dialogs.reverse()
    // GTK convierte los argumentos y la ruta elegida según la codificación de la sesión.
    const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || 'C'
    const env = /utf-?8/i.test(locale) ? process.env : { ...process.env, LC_ALL: 'C.UTF-8' }
    for (const { program, args } of dialogs) {
      try {
        const folder = await run(program, args, env)
        if (!isAbsolute(folder)) throw new Error('Elegí una carpeta del sistema de archivos.')
        return folder
      } catch (err) {
        const { code, stderr } = err as { code?: string | number; stderr?: string }
        // Cancelar devuelve 1 aun cuando GTK imprime avisos de dconf.
        if (code === 1 && !/cannot open display|could not connect to display/i.test(stderr ?? '')) return null
        if (code !== 'ENOENT') throw err
      }
    }
    if (!process.env.WSL_DISTRO_NAME) throw new Error('Selector de carpetas no disponible.')
    path = await windowsFolder('powershell.exe')
    if (path) path = wslShare(path) ? repoFolder(process.cwd(), path) : await run('wslpath', ['-u', path])
  }
  if (path && !isAbsolute(path)) throw new Error('Elegí una carpeta del sistema de archivos.')
  return path || null
}
