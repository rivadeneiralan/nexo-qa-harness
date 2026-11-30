#!/usr/bin/env node
import { run } from './commands.js'

try {
  console.log(await run(process.argv.slice(2)))
} catch (error) {
  const message = error instanceof Error ? error.message : 'Fallo inesperado.'
  console.error(message)
  process.exitCode = message === 'Operación cancelada.' ? 130 : 1
}
