import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { pickFolder } from '../src/folder-picker'

test.runIf(process.platform === 'linux')('el selector conserva las tildes y acepta cancelar aunque GTK emita avisos', async () => {
  const bin = await mkdtemp(join(tmpdir(), 'nexo-dialogo-'))
  const zenity = join(bin, 'zenity')
  const signal = new AbortController().signal
  try {
    vi.stubEnv('PATH', bin)
    vi.stubEnv('XDG_CURRENT_DESKTOP', 'GNOME')
    vi.stubEnv('LC_ALL', 'C')
    await writeFile(zenity, '#!/bin/sh\n[ "$LC_ALL" = "C.UTF-8" ] || exit 2\nprintf "%s\\n" "/tmp/Mi validación"\n', { mode: 0o755 })
    expect(await pickFolder(signal)).toBe('/tmp/Mi validación')
    await writeFile(zenity, '#!/bin/sh\necho "dconf-WARNING: dbus-launch unavailable" >&2\nexit 1\n')
    expect(await pickFolder(signal)).toBeNull()
  } finally {
    vi.unstubAllEnvs()
    await rm(bin, { recursive: true, force: true })
  }
})
