import { readFileSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'
import { expect, test, vi } from 'vitest'
import { helpLogo } from '../src/logo'
import { run, version } from '../src/commands'

vi.mock('@clack/prompts', { spy: true })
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
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const prompts = await import('@clack/prompts')
    const prompt = vi.spyOn(prompts, 'select').mockResolvedValueOnce(prompts.CANCEL_SYMBOL)
    try {
      await expect(run(['init', '--headless'])).rejects.toThrow('cancelada')
      expect(log.mock.calls[0]).toEqual([ascii])
    } finally { prompt.mockRestore(); log.mockRestore() }
  } finally {
    process.stdin.isTTY = input
    process.stdout.isTTY = output
    vi.unstubAllEnvs()
  }
})

test('el README muestra el logo original como imagen con ancho limitado', () => {
  const readme = readFileSync('README.md', 'utf8').replaceAll('\r\n', '\n')
  expect(readme).toContain('<img src="https://cdn.jsdelivr.net/npm/nexo-qa-harness@beta/docs/nexo.png" alt="NEXO by alanRivadeneira" width="600">')
  const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { files: string[] }
  expect(manifest.files).toContain('docs/nexo.png')
  expect(readFileSync('docs/nexo.png').subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
})

test('los diagramas del README son imágenes PNG incluidas en el paquete', () => {
  const readme = readFileSync('README.md', 'utf8')
  const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { files: string[] }
  for (const path of ['docs/flujo-inicio.png', 'docs/flujo-historia.png']) {
    expect(readme).toContain('https://cdn.jsdelivr.net/npm/nexo-qa-harness@beta/' + path)
    expect(manifest.files).toContain(path)
    expect(readFileSync(path).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  }
  expect(readme).not.toContain('```mermaid')
})
