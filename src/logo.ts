import { readFileSync } from 'node:fs'

// Adapta la marca a la terminal disponible.
export function helpLogo(
  input: Pick<typeof process.stdin, 'isTTY'> = process.stdin,
  output: Pick<typeof process.stdout, 'isTTY' | 'getColorDepth'> = process.stdout,
  env = process.env,
) {
  if (!input.isTTY || !output.isTTY || env.CI || env.CONTINUOUS_INTEGRATION) return ''

  const ascii = readFileSync(new URL('../nexo logo ascii.txt', import.meta.url), 'utf8')
  const depth = env.NO_COLOR || env.TERM === 'dumb' ? 1 : output.getColorDepth(env)
  if (depth < 4) return ascii

  const white = depth >= 24 ? '38;2;255;255;255' : '97'
  const green = depth >= 24 ? '38;2;0;255;0' : '92'
  return ascii.replace(/@+|\++/g, pixels =>
    `\x1b[${pixels[0] === '@' ? white : green}m${pixels}\x1b[0m`)
}
