import { join } from 'node:path'
import { statIfPresent, type Files } from './install.js'

const signals = ['pytest.ini', 'pyproject.toml', 'requirements.txt', 'package.json', 'playwright.config.ts',
  'playwright.config.js', 'playwright.config.mjs', 'tests/', 'e2e/', '.github/workflows/', '.gitlab-ci.yml', 'azure-pipelines.yml']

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
  return { framework: frameworks.join(', ') || undefined, evidence }
}
