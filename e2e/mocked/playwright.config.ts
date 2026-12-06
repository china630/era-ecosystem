import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const LAB_URL = process.env.PLAYWRIGHT_LAB_URL ?? 'http://127.0.0.1:9245';
const CLINIC_URL = process.env.PLAYWRIGHT_CLINIC_URL ?? 'http://127.0.0.1:3203';
const frontendDir = path.resolve('apps/era-lab-connector/frontend');
const isWin = process.platform === 'win32';

/** Windows: `npm` is npm.cmd — bare `npm` via spawn without shell → ENOENT on cmd.exe. */
function labWebServerCommand(): string {
  if (process.env.PLAYWRIGHT_LAB_WEBSERVER_CMD) return process.env.PLAYWRIGHT_LAB_WEBSERVER_CMD;
  if (isWin) {
    // Prefer node+vite to avoid cmd.exe / npm.cmd spawn issues in agent shells.
    return `node "${path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')}" --host 127.0.0.1 --port 9245`;
  }
  return 'npm run dev -- --host 127.0.0.1 --port 9245';
}

export default defineConfig({
  testDir: './specs',
  timeout: 60_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  updateSnapshots: process.env.UPDATE_BASELINE === '1' ? 'all' : 'missing',
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    trace: 'on-first-retry',
    locale: 'en-US',
  },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  projects: [
    {
      name: 'lab-connector',
      testMatch: /lab-connector\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: LAB_URL,
        viewport: { width: 1440, height: 900 },
      },
      snapshotPathTemplate: '{testDir}/../snapshots/lab-connector/{platform}/{arg}{ext}',
    },
    {
      name: 'lab-connector-1024',
      testMatch: /lab-connector\/(shell\.layout|board\.sendall|board\.scroll|dialog\.resize|unmatched\.flow)\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: LAB_URL,
        viewport: { width: 1024, height: 600 },
      },
      snapshotPathTemplate: '{testDir}/../snapshots/lab-connector/{platform}/{arg}{ext}',
    },
    {
      name: 'clinic',
      testMatch: /clinic\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: CLINIC_URL,
        viewport: { width: 1440, height: 900 },
      },
      snapshotPathTemplate: '{testDir}/../snapshots/clinic/{platform}/{arg}{ext}',
    },
  ],
  // Start Vite unless the caller already serves the UI (clinic job sets SKIP).
  // Do not gate on CI=true — GitHub Actions sets CI and still needs webServer for lab-connector.
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: labWebServerCommand(),
        cwd: frontendDir,
        url: LAB_URL,
        reuseExistingServer: !process.env.CI,
        env: { ...process.env, VITE_MOCK: '1', WAILS_VITE_PORT: '9245' },
        timeout: 120_000,
      },
});
