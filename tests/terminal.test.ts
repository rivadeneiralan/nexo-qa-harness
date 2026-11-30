import { spawn, execFileSync } from 'node:child_process'
import { cp, mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { parse } from 'yaml'

const cli = resolve('dist/cli.js')
type Step = [prompt: string, keys: string]

function terminal(cwd: string, configDir: string, command: string, steps: Step[] = []) {
  return new Promise<{ code: number | null; output: string }>((done, reject) => {
    const proc = spawn(process.execPath, [cli, command], { cwd, timeout: 8000,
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

test('terminal real con Git local, configuración compartida y tres modos', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'nexo-terminal-'))
  const repo = join(temp, 'nexo-qa-seeds')
  const user = join(temp, 'user')
  try {
    await cp('examples/nexo-qa-seeds', repo, { recursive: true })
    for (const args of [['init', '-q'], ['add', '.'], ['commit', '-qm', 'semillas']])
      execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid', ...args], { cwd: repo })
    const config = await terminal(temp, user, 'configure', [
      ['URL Git', pathToFileURL(repo).href + '\r'], ['rama, tag', '\r']
    ])
    expect(config.code, config.output).toBe(0)
    for (const [index, mode] of ['seed', 'adopt', 'libre'].entries()) {
      const root = join(temp, mode)
      await mkdir(root)
      const steps: Step[] = [['¿Cómo querés trabajar en este proyecto?', '\x1b[B'.repeat(index) + '\r'], ['¿Con qué asistentes', ' \r']]
      if (mode === 'seed') steps.push(['¿Qué plantilla', '\r'])
      if (mode === 'adopt') steps.push(['¿Qué framework utilizás?', 'Demo\r'])
      if (mode === 'libre') {
        steps.push(['¿Qué fuentes de historias', ' \x1b[B \r'], ['origen HTTPS', 'https://example.invalid\r'],
          ['tu organización en Azure DevOps', 'demo\r'], ['tu proyecto en Azure DevOps', 'QA\r'])
      } else steps.push(['¿Qué fuentes de historias', '\r'])
      steps.push(['¿Querés aplicar estos cambios?', 'y\r'])
      const result = await terminal(root, user, 'init', steps)
      expect(result.code, result.output).toBe(0)
      const project = parse(await readFile(join(root, '.nexo/config.yaml'), 'utf8'))
      expect(project.mode).toBe(mode)
      if (mode === 'libre') expect(project.integrations).toEqual({
        local: true, jira: { instance: 'https://example.invalid' }, azure: { organization: 'demo', project: 'QA' }
      })
      expect((await terminal(root, user, 'doctor')).output).toContain('Modo: ' + ['Utilizar una plantilla de automatización', 'Integrar un framework existente', 'Trabajar con QA funcional'][index])
      expect((await terminal(root, user, 'update')).output).toContain('al día')
    }
    expect((await terminal(temp, user, 'init', [['¿Cómo querés trabajar en este proyecto?', '\x03']])).code).toBe(130)
  } finally { await rm(temp, { recursive: true, force: true }) }
}, 40000)
