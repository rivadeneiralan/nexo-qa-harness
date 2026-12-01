import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { capabilitiesCommand, inventory } from '../src/capabilities'
test('reutiliza indicios del framework sin ejecutar scripts ni volcar configuración', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-cap-'))
  try {
    await mkdir(join(root, '.nexo'))
    await writeFile(join(root, '.nexo/config.yaml'), 'mode: libre\nassistants: [claude]')
    const manifest = JSON.stringify({ devDependencies: { '@playwright/test': '1', msw: '1' },
      scripts: { 'test:api': 'node ejecutable-privado.js' } })
    await writeFile(join(root, 'package.json'), manifest)
    await writeFile(join(root, 'requirements.txt'), 'pytest>=7\nrequests\n')
    await mkdir(join(root, 'fixtures'))
    const output = await capabilitiesCommand(['refresh'], root)
    expect(output).toContain('package.json · @playwright/test')
    expect(output).toContain('requirements.txt · pytest')
    expect(output).toContain('test:api')
    expect(output).not.toContain('ejecutable-privado')
    const rows = JSON.parse(output).capabilities
    expect(rows.find((r: { capability: string }) => r.capability === 'mobile').status).toBe('sin indicios')
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(manifest)
    await writeFile(join(root, 'package.json'), '{')
    expect(await capabilitiesCommand([], root)).toContain('test:api')
    expect((await inventory(root)).warnings).toHaveLength(1)
    await expect(capabilitiesCommand(['repo', 'ajeno'], root)).rejects.toThrow('repositorio')
  } finally { await rm(root, { recursive: true, force: true }) }
})
