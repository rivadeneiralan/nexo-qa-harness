import { defineConfig } from '@playwright/test'

export default defineConfig({
  projects: ['api', 'bff', 'web'].map(name => ({
    name, testDir: './tests/' + name,
    use: { channel: process.env.QA_BROWSER_CHANNEL }
  }))
})
