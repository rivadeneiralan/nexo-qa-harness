import { spawnSync } from 'node:child_process'
import { expect, test, vi } from 'vitest'
import { repoFolder, wslShare } from '../src/wsl'
import { gitRead } from '../src/repos'

vi.mock('node:child_process', { spy: true })
const share = String.raw`\\wsl.localhost\Ubuntu\home\alan\repos con espacios`

test('expande el directorio personal en rutas Windows y Linux', () => {
  expect(repoFolder('/tmp/qa', '~/github', 'linux', 'Ubuntu', '/home/alan')).toBe('/home/alan/github')
  expect(repoFolder('/tmp/qa', '~', 'linux', 'Ubuntu', '/home/alan')).toBe('/home/alan')
  expect(repoFolder('C:/qa', '~/github', 'win32', undefined, 'C:/Users/Alan')).toBe('C:\\Users\\Alan\\github')
})

test('resuelve rutas pegadas desde Windows y desde la misma distribución', () => {
  expect(wslShare(share)).toEqual({ distro: 'Ubuntu', path: '/home/alan/repos con espacios' })
  expect(wslShare('//wsl$/Ubuntu/home/alan')).toEqual({ distro: 'Ubuntu', path: '/home/alan' })
  expect(repoFolder('C:/qa', '"' + share + '"', 'win32')).toBe(share)
  expect(repoFolder('/tmp/qa', share, 'linux', 'ubuntu')).toBe('/home/alan/repos con espacios')
  expect(() => repoFolder('/tmp/qa', share, 'linux', 'Debian')).toThrow('distribución')
  expect(() => repoFolder('C:/qa', '/home/alan', 'win32')).toThrow('Desde Windows')
  expect(repoFolder('C:/qa', '../repositorios', 'win32')).toBe('C:\\repositorios')
})

test.runIf(process.platform === 'win32')('consulta Git con argumentos literales dentro de la distribución seleccionada', () => {
  vi.mocked(spawnSync).mockReturnValue({ status: 0, stdout: '/home/alan/repos con espacios\n' } as ReturnType<typeof spawnSync>)
  expect(gitRead(share, ['rev-parse', '--show-toplevel'])).toBe('/home/alan/repos con espacios')
  expect(spawnSync).toHaveBeenCalledWith('wsl.exe', [
    '--distribution', 'Ubuntu', '--exec', 'env', 'GIT_NO_LAZY_FETCH=1', 'GIT_OPTIONAL_LOCKS=0', 'GIT_TERMINAL_PROMPT=0',
    'git', '-C', '/home/alan/repos con espacios', 'rev-parse', '--show-toplevel'
  ], expect.anything())
})
