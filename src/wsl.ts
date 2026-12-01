import { resolve, win32 } from 'node:path'

export function wslShare(path: string) {
  const unc = path.replaceAll('/', '\\').replace(/^\\\\\?\\UNC\\/i, '\\\\')
  const match = /^\\\\(?:wsl\.localhost|wsl\$)\\([^\\]+)(?:\\(.*))?$/i.exec(unc)
  if (!match) return
  if (!/^[\w][\w.-]*$/.test(match[1])) throw new Error('Revisá el nombre de tu distribución con wsl -l -q.')
  return { distro: match[1], path: '/' + (match[2] ?? '').replaceAll('\\', '/') }
}

export function repoFolder(root: string, raw: string, platform = process.platform, distro = process.env.WSL_DISTRO_NAME) {
  const path = raw.trim().replace(/^"(.*)"$/, '$1')
  const share = wslShare(path)
  if (platform === 'win32') {
    if (/^\/(?!\/)/.test(path)) throw new Error('Desde Windows pegá la ruta de WSL que muestra el Explorador. Desde Ubuntu usá la ruta /home/ de Linux.')
    return win32.resolve(root, path)
  }
  if (!share) return resolve(root, path)
  if (share.distro.toLowerCase() !== distro?.toLowerCase()) throw new Error('Abrí Nexo en la distribución que contiene los repositorios o usá la ruta de red desde Windows.')
  return share.path
}
