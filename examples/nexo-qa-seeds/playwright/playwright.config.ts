import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.QA_RUN_ID ??= randomUUID().slice(0, 18)
export default defineConfig({
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['./src/reporting/summary.ts'],
  ],
  use: { trace: 'off', screenshot: 'off', video: 'off' },
  projects: [
    { name: 'backend', testDir: './tests/api' },
    { name: 'bff', testDir: './tests/bff' },
    { name: 'front', testDir: './tests/front', use: { channel: process.env.QA_BROWSER_CHANNEL } },
    { name: 'contract-audit', testDir: './tests/contracts' },
    { name: 'utilities', testDir: './tests/utilities' },
  ],
})
