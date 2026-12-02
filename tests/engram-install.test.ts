import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { binaryInstaller, installArchive, releaseArchive } from '../src/engram-install'
import { digest } from '../src/native'
import { withEngram } from '../src/engram-mcp'

vi.mock('../src/engram-mcp', () => ({ release: '3.7.2', withEngram: vi.fn() }))

test('selecciona los seis archivos fijados del release', () => {
  const hashes = new Set<string>()
  for (const [platform, os] of [['win32', 'windows'], ['darwin', 'darwin'], ['linux', 'linux']]) {
    for (const [arch, suffix] of [['x64', 'amd64'], ['arm64', 'arm64']]) {
      const item = releaseArchive(platform, arch)!
      expect(item.name).toBe('engram_3.7.2_' + os + '_' + suffix + (os === 'windows' ? '.zip' : '.tar.gz'))
      expect(item.sha).toMatch(/^[a-f0-9]{64}$/)
      hashes.add(item.sha)
    }
  }
  expect(hashes.size).toBe(6)
  expect(releaseArchive('linux', 'ia32')).toBeUndefined()
})

test('una descarga bloqueada o una carpeta fuera del PATH no instala nada', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-descarga-'))
  try {
    vi.stubEnv('PATH', '')
    expect(binaryInstaller()).toBeUndefined()
    if (process.platform === 'win32') {
      vi.stubEnv('APPDATA', root)
      vi.stubEnv('PATH', join(root, 'npm'))
      vi.stubGlobal('fetch', async () => new Response('', { status: 403 }))
      await expect(binaryInstaller()!.install()).rejects.toThrow('403')
      expect(await readdir(root)).toEqual([])
    }
  } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await rm(root, { recursive: true, force: true }) }
})

test('exige extracción y arranque antes de publicar; preserva ejecutables existentes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-archivo-'))
  try {
    const dir = join(root, 'bin')
    await mkdir(dir)
    const archive = releaseArchive(process.platform, process.arch)!
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot!, 'System32/tar.exe') : '/usr/bin/tar'
    await writeFile(join(root, archive.binary), 'fixture')
    execFileSync(tar, ['-cf', 'fixture.tar', archive.binary], { cwd: root })
    const bytes = await readFile(join(root, 'fixture.tar'))
    const sample = { ...archive, sha: digest(bytes) }
    await expect(installArchive(dir, join(root, 'sin-tar'), sample, bytes)).rejects.toThrow('tar')
    vi.mocked(withEngram).mockRejectedValueOnce(new Error('Permiso de ejecución denegado'))
    await expect(installArchive(dir, tar, sample, bytes)).rejects.toThrow('denegado')
    expect(await readdir(dir)).toEqual([])
    await writeFile(join(dir, archive.binary), 'binario del equipo')
    await expect(installArchive(dir, tar, sample, bytes)).rejects.toThrow('EEXIST')
    expect(await readFile(join(dir, archive.binary), 'utf8')).toBe('binario del equipo')
    await expect(installArchive(join(dir, archive.binary), tar, sample, bytes)).rejects.toThrow()
  } finally { await rm(root, { recursive: true, force: true }) }
})
