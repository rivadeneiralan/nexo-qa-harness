import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { activitiesCommand, catalogUrl } from '../src/activities'
import { utilitiesCommand } from '../src/utilities'

test.each(['seed', 'adopt', 'libre'])('complementos optativos en %s preservan el framework', async mode => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-utility-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), JSON.stringify({ mode, assistants: ['claude'] }))
    await writeFile(join(root, '.nexo/activities.yaml'), await readFile(catalogUrl))
    const manifest = '{"devDependencies":{"@playwright/test":"1"}}'
    await writeFile(join(root, 'package.json'), manifest)
    const run = (...args: string[]) => utilitiesCommand(args, root)
    expect(JSON.parse(await run())).toEqual([])
    expect(JSON.parse(await run('for', 'web')).options).toEqual([])
    expect(JSON.parse(await run('for', 'mobile')).options[0].id).toBe('mobile-mcp')
    await expect(activitiesCommand('synthetic-data', root)).rejects.toThrow('disponible')
    await run('enable', 'faker')
    expect(JSON.parse(await activitiesCommand('synthetic-data', root)).activities[0].profile).toBe('deterministic')
    await expect(run('data', 'bad', '3')).rejects.toThrow('semilla')
    await run('disable', 'faker')
    await expect(run('data', '1', '3')).rejects.toThrow('elegí')
    await run('enable', 'mobile-mcp')
    expect(JSON.parse(await run())[0].status).toContain('Verificá el MCP')
    await run('disable', 'mobile-mcp')
    expect(JSON.parse(await run())).toEqual([])
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(manifest)
    await expect(run('matrix', 'modelo.txt')).rejects.toThrow('PICT')
  } finally { await rm(root, { recursive: true, force: true }) }
})
