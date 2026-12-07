import { localFile } from './local-files.js'
import { join } from 'node:path'
import { statIfPresent, type Files } from './install.js'

const signals = ['pytest.ini', 'pyproject.toml', 'requirements.txt', 'package.json', 'playwright.config.ts',
  'playwright.config.js', 'playwright.config.mjs', 'tests/', 'e2e/', '.github/workflows/', '.gitlab-ci.yml', 'azure-pipelines.yml']

// Busca indicios del framework en el proyecto y en los archivos pendientes.
export async function discover(root: string, files: Files) {
  const evidence: string[] = []
  for (const name of signals) {
    const directory = name.endsWith('/')
    const pending = directory ? [...files.keys()].some(p => p.startsWith(name)) : files.has(name)
    if (name.startsWith('.github/') && (await statIfPresent(join(root, '.github')))?.isSymbolicLink()) continue
    const stat = await statIfPresent(join(root, name.replace(/\/$/, '')))
    if (pending || (directory ? stat?.isDirectory() : stat?.isFile())) evidence.push(name)
  }
  const frameworks = []
  if (evidence.includes('pytest.ini')) frameworks.push('Pytest')
  if (evidence.some(p => p.startsWith('playwright.config.'))) frameworks.push('Playwright')
  if (evidence.includes('package.json')) {
    try {
      const pkg = JSON.parse(String(files.get('package.json') ?? await localFile(root, 'package.json')))
      const deps = { ...pkg.dependencies, ...pkg.devDependencies }
      for (const [name, label] of [['@playwright/test', 'Playwright'], ['cypress', 'Cypress'], ['vitest', 'Vitest'], ['jest', 'Jest']])
        if (Object.hasOwn(deps, name) && !frameworks.includes(label)) frameworks.push(label)
    } catch { /* Un manifest ilegible queda pendiente de verificar. */ }
  }
  if (!frameworks.length && evidence.includes('requirements.txt')) {
    const requirements = String(files.get('requirements.txt') ?? await localFile(root, 'requirements.txt'))
    if (/^pytest\b/im.test(requirements)) frameworks.push('Pytest')
  }
  return { framework: frameworks.join(', ') || undefined, evidence }
}
