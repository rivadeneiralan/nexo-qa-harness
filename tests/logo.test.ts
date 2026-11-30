import { readFileSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'
import { expect, test, vi } from 'vitest'
import { helpLogo } from '../src/logo'
import { run, version } from '../src/commands'

const ascii = readFileSync('nexo logo ascii.txt', 'utf8')

function render(depth: number, env = {}, stdin = true, stdout = true) {
  return helpLogo(
    { isTTY: stdin },
    { isTTY: stdout, getColorDepth: () => depth },
    env,
  )
}

test('cada píxel tiene su color; la firma y los espacios quedan sin estilo', () => {
  const logo = render(24)
  expect(stripVTControlCharacters(logo)).toBe(ascii)
  expect(logo.replace(/\x1b\[38;2;0;255;0m(\++)\x1b\[0m/g, '$1')
    .replace(/\x1b\[38;2;255;255;255m(@+)\x1b\[0m/g, '$1')).toBe(ascii)
  expect(logo.replace(/\x1b\[38;2;0;255;0m\++\x1b\[0m/g, '')
    .replace(/\x1b\[38;2;255;255;255m@+\x1b\[0m/g, '')).not.toMatch(/[@+]/)
  expect(stripVTControlCharacters(render(4))).toBe(ascii)
})

test('sin color conserva el archivo completo; sin terminal o en CI lo omite', () => {
  expect(render(1)).toBe(ascii)
  expect(render(24, { NO_COLOR: '1' })).toBe(ascii)
  expect(render(24, { TERM: 'dumb' })).toBe(ascii)
  expect(render(24, { NO_COLOR: '' })).toContain('\x1b[')
  expect(render(24, { CI: 'true' })).toBe('')
  expect(render(24, {}, false, true)).toBe('')
  expect(render(24, {}, true, false)).toBe('')
})

test('las dos entradas de ayuda comparten el logo; la versión permanece procesable', async () => {
  vi.stubEnv('CI', '')
  vi.stubEnv('CONTINUOUS_INTEGRATION', '')
  vi.stubEnv('NO_COLOR', '1')
  const input = process.stdin.isTTY, output = process.stdout.isTTY
  try {
    process.stdin.isTTY = process.stdout.isTTY = true
    const help = await run([])
    expect(help.startsWith(ascii + '\n\nUso:')).toBe(true)
    expect(await run(['--help'])).toBe(help)
    expect(await run(['--version'])).toBe(version)
  } finally {
    process.stdin.isTTY = input
    process.stdout.isTTY = output
    vi.unstubAllEnvs()
  }
})
