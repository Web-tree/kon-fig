import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.BASE_URL
if (!baseURL) throw new Error('BASE_URL must name the origin under test, e.g. https://staging.kon-fig.com')

export default defineConfig({
  testDir: '.',
  // *.e2e.ts, not *.spec.ts: the repository's `bun test` would pick up a spec file.
  testMatch: '*.e2e.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // In-cluster fetches of CDN assets are slow from an ARC runner.
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
