import { defineConfig, devices } from '@playwright/test'

/** The tests need a running application with the sample data. See CONTRIBUTING.md. */
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.QUALITY_URL ?? 'http://localhost:8080',
    // For example "msedge", to use an installed browser instead of a downloaded one.
    channel: process.env.BROWSER_CHANNEL,
    trace: 'retain-on-failure',
    timezoneId: 'Europe/Rome',
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.BROWSER_CHANNEL } }],
})
