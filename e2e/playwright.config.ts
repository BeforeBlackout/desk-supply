import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const root = process.cwd();
const testUrl = 'postgresql://postgres:postgres@localhost:5432/ecommerce_test?schema=public';
process.env.DATABASE_URL = testUrl;

export default defineConfig({
  testDir: path.join(root, 'e2e'),
  testMatch: '*.spec.ts',
  globalSetup: path.join(root, 'e2e/global-setup.ts'),
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `${process.execPath} dist/main.js`,
      cwd: path.join(root, 'apps/api'),
      url: 'http://localhost:3101/catalog?currency=GBP',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        DATABASE_URL: testUrl,
        PORT: '3101',
      },
    },
    {
      command: `${path.join(root, 'apps/web/node_modules/.bin/next')} start --port 3100`,
      cwd: path.join(root, 'apps/web'),
      url: 'http://localhost:3100',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        API_URL: 'http://localhost:3101',
        PORT: '3100',
      },
    },
  ],
});
