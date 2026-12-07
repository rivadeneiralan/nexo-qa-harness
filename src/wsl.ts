import { posix, win32 } from 'node:path'
import { homedir } from 'node:os'

// Identifica la distribución y la ruta Linux de un recurso compartido.
export function wslShare(path: string) {
  const unc = path.replaceAll('/', '\\').replace(/^\\\\\?\\UNC\\/i, '\\\\')
  const match = /^\\\\(?:wsl\.localhost|wsl\$)\\([^\\]+)(?:\\(.*))?$/i.exec(unc)
  if (!match) return
  if (!/^[\w][\w.-]*$/.test(match[1])) throw new Error('Revisá el nombre de tu distribución con wsl -l -q.')
  return { distro: match[1], path: '/' + (match[2] ?? '').replaceAll('\\', '/') }
}

// Interpreta la ruta elegida desde el directorio de trabajo del QA.
export function repoFolder(root: string, raw: string, platform = process.platform, distro = process.env.WSL_DISTRO_NAME, home = homedir()) {
  let path = raw.trim().replace(/^"(.*)"$/, '$1')
  if (path === '~' || /^~[\\/]/.test(path)) {
    const paths = platform === 'win32' ? win32.resolve : posix.resolve
    path = paths(home, path.slice(2))
  }
  const share = wslShare(path)
  if (platform === 'win32') {
    if (/^\/(?!\/)/.test(path)) throw new Error('Desde Windows pegá la ruta de WSL que muestra el Explorador. Desde Ubuntu usá la ruta /home/ de Linux.')
    return win32.resolve(root, path)
  }
  if (!share) return posix.resolve(root, path)
  if (share.distro.toLowerCase() !== distro?.toLowerCase()) throw new Error('Abrí Nexo en la distribución que contiene los repositorios o usá la ruta de red desde Windows.')
  return share.path
}
