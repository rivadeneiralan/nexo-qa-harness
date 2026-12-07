import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

export const cli = ['--require', resolve('tests/fixtures/hosts.cjs'), ...(process.env.NEXO_TEST_REAL_ENGRAM ? [] : ['--require', resolve('tests/fixtures/engram.cjs')]), process.env.NEXO_TEST_CLI || resolve('dist/cli.js')]
export type Step = [prompt: string, keys: string]

export function terminal(cwd: string, configDir: string, command: string, steps: Step[] = [], args = cli) {
  return new Promise<{ code: number | null; output: string }>((done, reject) => {
    const proc = spawn(process.execPath, [...args, ...command.split(' ')], { cwd, timeout: 8000,
      env: { ...process.env, APPDATA: configDir, XDG_CONFIG_HOME: configDir, NO_COLOR: '1' } })
    let output = '', pending = ''
    proc.on('error', reject)
    proc.stderr.on('data', data => { output += data })
    proc.stdout.on('data', data => {
      output += data
      pending += data
      const next = steps[0]
      if (next && pending.includes(next[0])) {
        steps.shift()
        pending = ''
        proc.stdin.write(next[1])
        if (!steps.length) proc.stdin.end()
      }
    })
    proc.on('close', code => done({ code, output }))
  })
}
