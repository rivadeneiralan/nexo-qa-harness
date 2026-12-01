import { expect, test, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readSource, saveSource, validateSource, configure } from '../src/config'
import * as clack from '@clack/prompts'
vi.mock('@clack/prompts', { spy: true })

test('la configuración es global y las entradas inválidas o canceladas preservan la anterior', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nexo-'))
  vi.stubEnv(process.platform === 'win32' ? 'APPDATA' : 'XDG_CONFIG_HOME', dir)
  const source = { repository: 'https://example.org/qa/nexo-qa-seeds.git', ref: 'stable' }
  try {
    expect(await readSource()).toBeUndefined()
    await saveSource(source)
    const cwd = vi.spyOn(process, 'cwd')
    for (const project of ['a', 'b']) {
      cwd.mockReturnValue(join(dir, project))
      expect(await readSource()).toEqual(source)
    }
    await expect(saveSource({ repository: 'https://secret@example.org/nexo-qa-seeds' })).rejects.toThrow()
    vi.spyOn(clack, 'text').mockResolvedValueOnce(source.repository).mockResolvedValueOnce(clack.CANCEL_SYMBOL)
    await expect(configure()).rejects.toThrow('cancelada')
    expect(await readSource()).toEqual(source)
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true, force: true })
  }
})

test.each(['https://example.org/equipo/otro.git', 'ssh://git@example.org:2222/equipo/plantillas',
  'git@example.org:plantillas.git', 'git@example.org:equipo/qa/catalogo.git', 'file:///tmp/mis%20plantillas'])('admite %s', repository => {
  expect(validateSource({ repository, ref: 'release/v1' })).toEqual({ repository, ref: 'release/v1' })
})

test.each(['https://example.org/', 'https://example.org/qa?token=x', 'https://example.org/qa#ref',
  'https://usuario:clave@example.org/equipo/qa', 'ssh://usuario@example.org/qa', 'http://example.org/qa', 'ext::git'])('rechaza %s', repository => {
  expect(() => validateSource({ repository })).toThrow()
})

test.each(['--all', 'a..b', 'dos palabras'])('rechaza la referencia %s', ref => {
  expect(() => validateSource({ repository: 'https://example.org/equipo', ref })).toThrow('referencia')
})
