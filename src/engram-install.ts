import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { constants } from 'node:fs'
import { access, link, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'

const version = '3.7.2'
// Huellas de checksums.txt en el release oficial que se probó con Nexo.
const windowsArchives = {
  x64: ['amd64', '515a716ce966202058d4b9f310626fde72583cfc64ccefbf0dcc81456260089c'],
  arm64: ['arm64', '01e4f5dab2f941cf810d1373e7c6998c014499bee9c2d5783e34da94c70ac7f2']
}

export async function windowsInstaller() {
  if (process.platform !== 'win32' || !process.env.APPDATA || !process.env.SystemRoot ||
      (process.arch !== 'x64' && process.arch !== 'arm64')) return
  const dir = join(process.env.APPDATA, 'npm')
  const tar = join(process.env.SystemRoot, 'System32', 'tar.exe')
  if (!process.env.PATH?.split(delimiter).some(p => p && resolve(p).toLowerCase() === resolve(dir).toLowerCase())) return
  try { await access(dir, constants.W_OK); await access(tar) } catch { return }
  const [arch, hash] = windowsArchives[process.arch]
  return {
    label: 'Descargar Engram ' + version + ' desde GitHub',
    hint: 'Instalar en ' + join(dir, 'engram.exe'),
    async install() {
      const url = 'https://github.com/Gentleman-Programming/engram/releases/download/v' + version +
        '/engram_' + version + '_windows_' + arch + '.zip'
      const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
      if (!response.ok) throw new Error('GitHub no pudo entregar el archivo.')
      const archive = Buffer.from(await response.arrayBuffer())
      if (createHash('sha256').update(archive).digest('hex') !== hash) throw new Error('La descarga no coincide con el SHA-256 del release.')
      const staging = await mkdtemp(join(dir, '.nexo-engram-'))
      try {
        const zip = join(staging, 'engram.zip')
        await writeFile(zip, archive)
        const extracted = spawnSync(tar, ['-xf', zip, '-C', staging, 'engram.exe'], { windowsHide: true, timeout: 30000 })
        if (extracted.status !== 0) throw new Error('Windows no pudo extraer engram.exe.')
        await link(join(staging, 'engram.exe'), join(dir, 'engram.exe'))
      } finally { await rm(staging, { recursive: true, force: true }) }
    }
  }
}
