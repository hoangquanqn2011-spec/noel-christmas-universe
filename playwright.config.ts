import { defineConfig } from '@playwright/test';

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  // CI has no GPU: a single software-GL context avoids two workers competing
  // for the same CPU. Locally two workers keep the suite fast.
  workers: isCi ? 1 : 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  // Software WebGL in CI is an order of magnitude slower than a real GPU.
  timeout: isCi ? 120_000 : 60_000,
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...(isCi ? {} : { channel: 'chrome' }),
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    permissions: ['camera'],
    launchOptions: {
      // A deterministic synthetic camera; no physical device is required in CI.
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -- --port 4173',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !isCi,
      timeout: 120_000,
    },
    {
      // A production preview for the offline journey: the service worker only
      // registers in a real build, never on the Vite dev server.
      command: 'npm run build && npm run preview -- --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: !isCi,
      timeout: 240_000,
    },
  ],
});
