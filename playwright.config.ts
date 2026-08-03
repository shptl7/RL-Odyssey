import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests run against the dev server, started automatically. They cover the things unit
 * tests structurally cannot: routing, dialog focus behaviour, canvas labs actually stepping,
 * accessibility labelling, and mobile layout.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,

  /**
   * The labs run real simulations at 20-50 Hz on a canvas, so each page is genuinely
   * CPU-hungry. With one worker per core the pages starve each other and fail with timeouts
   * on trivial actions — which looks like flakiness but is just contention.
   */
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },

  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],

  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },

  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      // Lab *behaviour* is identical across viewports and expensive to run, so it's covered
      // once on desktop. Mobile runs the checks that are actually viewport-dependent.
      testMatch: /(accessibility|navigation|responsive)\.spec\.ts/,
    },
  ],

  webServer: {
    /**
     * Locally: the dev server, so a failing test can be re-run against live edits.
     * In CI: the built output, because lazy-loaded lab chunks and the deferred KaTeX import
     * only exist after a build — a broken dynamic import would pass against `dev` and fail
     * in production. CI runs `npm run build` first.
     */
    command: process.env.CI
      ? 'npm run preview -- --port 5173 --strictPort'
      : 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
