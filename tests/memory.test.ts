import { expect, test, vi } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import * as prompts from '@clack/prompts'
import { init } from '../src/init'
import { parse } from 'yaml'
import { binaryInstaller } from '../src/engram-install'
import { memoryPlan, prepareEngram, memoryCommand } from '../src/memory'
import { applyPlan } from '../src/install'
vi.mock('../src/engram-mcp', () => ({ release: '3.7.2', withEngram: async () => {} }))
vi.mock('@clack/prompts', { spy: true })
vi.mock('node:child_process', { spy: true })
test('conserva otros servidores al activar y desactivar ambos hosts', async () => {
  vi.mocked(spawnSync).mockReturnValue({ status: 0, stdout: 'engram 3.7.2\n  mcp [--tools=PROFILE] [--project NAME]' } as ReturnType<typeof spawnSync>)
  const root = await mkdtemp(join(tmpdir(), 'nexo-mem-'))
  try {
    const path = join(root, '.mcp.json')
    const other = { command: 'local' }
    await writeFile(path, JSON.stringify({ mcpServers: { other } }))
    const plan = await memoryPlan(root, ['codex', 'claude'])
    expect(await readFile(path, 'utf8')).not.toContain('nexo-engram')
    await applyPlan(root, plan.files, plan.originals)
    expect((await memoryPlan(root, ['codex', 'claude'], plan.memory)).files.size).toBe(0)
    const codexPath = join(root, '.codex/config.toml')
    const codex = await readFile(codexPath, 'utf8')
    expect(codex).toContain('ENGRAM_CLOUD_AUTOSYNC = "0"')
    await writeFile(codexPath, codex + 'startup_timeout_sec = 120\n')
    await expect(memoryPlan(root, ['codex'], plan.memory, true)).rejects.toThrow('existente')
    await writeFile(codexPath, codex.replaceAll('\n', '\r\n'))
    const off = await memoryPlan(root, ['codex', 'claude'], plan.memory, true)
    await applyPlan(root, off.files, off.originals)
    expect(JSON.parse(await readFile(path, 'utf8')).mcpServers).toEqual({ other })
    expect(JSON.parse(await readFile(join(root, '.engram/config.json'), 'utf8')).project_name).toBe(plan.memory.project)
    await writeFile(path, '{"mcpServers":{"nexo-engram":{"command":"ajeno"}}}')
    await expect(memoryPlan(root, ['claude'], plan.memory)).rejects.toThrow('existente')
  } finally { await rm(root, { recursive: true, force: true }) }
})
test('explica cómo continuar si Engram no responde con una versión', async () => {
  vi.mocked(spawnSync).mockReturnValue({ status: null } as ReturnType<typeof spawnSync>)
  await expect(memoryPlan('.', ['claude'])).rejects.toThrow('instalá Engram')
})

test('un binario sin alcance por proyecto deja la integración deshabilitada', async () => {
  vi.mocked(spawnSync).mockReturnValue({ status: 0, stdout: 'engram 1.0.0' } as ReturnType<typeof spawnSync>)
  await expect(memoryPlan('.', ['codex'])).rejects.toThrow('alcance por proyecto')
})

test('instala con consentimiento y vuelve a comprobar el binario y su MCP', async () => {
  let installed = false
  const result = (status: number | null, stdout = '', error?: Error) => ({ status, stdout, error }) as ReturnType<typeof spawnSync>
  const proc = vi.mocked(spawnSync).mockImplementation((command, args) => {
    if (command === 'go') {
      if (args?.[0] === 'install') installed = true
      return result(0)
    }
    if (command === 'engram' && installed) return result(0, args?.[0] === 'version' ? 'engram 3.7.2' : '  mcp [--tools=PROFILE] [--project NAME]')
    return result(null, '', Object.assign(new Error(), { code: 'ENOENT' }))
  })
  vi.mocked(prompts.select).mockResolvedValueOnce('go')
  expect(await prepareEngram(true)).toBe('3.7.2')
  expect(proc).toHaveBeenCalledWith('go', ['install', 'github.com/Gentleman-Programming/engram/v3/cmd/engram@v3.7.2'], expect.anything())
})

test('la cancelación ocurre antes del wizard y conserva el destino vacío', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-preflight-'))
  try {
    vi.mocked(spawnSync).mockReturnValue({ status: null, error: { code: 'ENOENT' } } as ReturnType<typeof spawnSync>)
    vi.mocked(prompts.select).mockResolvedValueOnce('later')
    vi.mocked(prompts.multiselect).mockClear()
    await expect(init(root)).rejects.toThrow('cancelada')
    expect(prompts.multiselect).not.toHaveBeenCalled()
    expect(await readdir(root)).toEqual([])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('reparar un proyecto anterior conserva historias y otras integraciones', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-pendiente-'))
  try {
    await mkdir(join(root, '.nexo'))
    const path = join(root, '.nexo/config.yaml')
    await writeFile(path, 'mode: libre\nassistants: [codex]\nintegrations: {local: true, engram: true}\n')
    vi.mocked(spawnSync).mockReturnValue({ status: 0, stdout: 'engram 3.7.2\n  mcp [--tools=PROFILE] [--project NAME]' } as ReturnType<typeof spawnSync>)
    await memoryCommand('enable', root)
    const config = parse(await readFile(path, 'utf8'))
    expect(config.integrations).toEqual({ local: true })
    expect(config.memory.project).toMatch(/^nexo-/)
    await expect(memoryCommand('disable', root)).rejects.toThrow('obligatorio')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test.runIf(process.platform === 'win32' && ['arm64', 'x64'].includes(process.arch))('rechaza una descarga con otra huella sin instalar el binario', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'nexo-bin-'))
  const bin = join(profile, 'npm')
  try {
    await mkdir(bin)
    vi.stubEnv('APPDATA', profile)
    vi.stubEnv('PATH', bin)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('archivo inesperado')))
    const installer = await binaryInstaller()
    expect(installer?.hint).toContain(bin)
    await expect(installer!.install()).rejects.toThrow('SHA-256')
    expect(await readdir(bin)).toEqual([])
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await rm(profile, { recursive: true, force: true })
  }
})
