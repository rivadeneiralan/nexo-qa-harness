import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { chmod, link, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'
import { release, withEngram } from './engram-mcp.js'

const hashes = {
  win32: { x64: '515a716ce966202058d4b9f310626fde72583cfc64ccefbf0dcc81456260089c', arm64: '01e4f5dab2f941cf810d1373e7c6998c014499bee9c2d5783e34da94c70ac7f2' },
  linux: { x64: '8db9d5db1c1574b8b830aac4ffbe86c024014aed6b9a3f0406ac3361a152cdf0', arm64: 'cdbbcb68d3e842d3e52e27edccef55e6fe98ce3cdbc90cd79894323b029efb50' },
  darwin: { x64: 'd35623443a5d85e8f78338cda5d0bb73b2f7ec6217a57e4abb71904a3e0d6287', arm64: 'f96e08db8f47ca49ebc034eba30e468db81eb56df98f9bf21a73366b510695e4' }
}

// Identifica el archivo oficial y su huella para una plataforma compatible.
export function releaseArchive(platform: string, arch: string) {
  if ((platform !== 'win32' && platform !== 'linux' && platform !== 'darwin') || (arch !== 'x64' && arch !== 'arm64')) return
  const windows = platform === 'win32'
  const name = ['engram', release, windows ? 'windows' : platform, arch === 'x64' ? 'amd64' : arch].join('_') + (windows ? '.zip' : '.tar.gz')
  return { name, sha: hashes[platform][arch], binary: windows ? 'engram.exe' : 'engram' }
}

// Ofrece descarga directa solo si hay un destino personal en el PATH.
export function binaryInstaller() {
  const archive = releaseArchive(process.platform, process.arch)
  if (!archive || process.platform === 'win32' && !process.env.SystemRoot) return
  const windows = process.platform === 'win32'
  const dirs = windows ? (process.env.APPDATA ? [join(process.env.APPDATA, 'npm')] : []) : [join(homedir(), '.local/bin'), join(homedir(), 'bin')]
  const normalize = (p: string) => windows ? resolve(p).toLowerCase() : resolve(p)
  const paths = (process.env.PATH ?? '').split(delimiter).filter(Boolean).map(normalize)
  const dir = dirs.find(d => paths.includes(normalize(d)))
  if (!dir) return
  const tar = windows ? join(process.env.SystemRoot!, 'System32/tar.exe') : '/usr/bin/tar'
  const destination = join(dir, archive.binary)
  return {
    label: 'Descargar Engram ' + release + ' desde GitHub', hint: 'Instalar en ' + destination,
    async install() {
      const url = 'https://github.com/Gentleman-Programming/engram/releases/download/v' + release + '/' + archive.name
      const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
      if (!response.ok) throw new Error('GitHub no pudo entregar el archivo (HTTP ' + response.status + ').')
      const bytes = Buffer.from(await response.arrayBuffer())
      await installArchive(dir, tar, archive, bytes)
    }
  }
}

// Verifica la huella y el protocolo MCP antes de incorporar el ejecutable al PATH.
export async function installArchive(dir: string, tar: string, archive: NonNullable<ReturnType<typeof releaseArchive>>, bytes: Buffer) {
  if (createHash('sha256').update(bytes).digest('hex') !== archive.sha) throw new Error('La descarga no coincide con el SHA-256 del release.')
  await mkdir(dir, { recursive: true })
  const staging = await mkdtemp(join(dir, '.nexo-engram-'))
  try {
    await writeFile(join(staging, archive.name), bytes)
    const result = spawnSync(tar, ['-xf', archive.name, archive.binary], { cwd: staging, windowsHide: true, timeout: 30000 })
    if (result.status !== 0) throw new Error('Revisá los permisos y la disponibilidad de tar para extraer ' + archive.name + '.')
    const exe = join(staging, archive.binary)
    if (process.platform !== 'win32') await chmod(exe, 0o755)
    await withEngram(staging, 'nexo-preflight', async () => {}, true, exe)
    await link(exe, join(dir, archive.binary))
  } finally { await rm(staging, { recursive: true, force: true }) }
}
