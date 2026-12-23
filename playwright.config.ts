// End to end tests of the built page in a real browser. The visitor's AI is played by a wallet of the tests
// (e2e/playedWallet.ts), so they need no account and no network, and everything after the model is the real thing.

import { defineConfig } from '@playwright/test';

const PORT = 4711;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 120_000,
  // The truck is drawn in software where the tests run, which holds the page up now and then.
  expect: { timeout: 25_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    // Things appear in place, so a machine that draws 3D in software keeps up.
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: {
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
