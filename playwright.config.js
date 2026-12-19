import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Reuse a cached Playwright Chromium when present (offline-friendly); otherwise
// let Playwright resolve its own installed browser.
const cachedBrowsers = [
  path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
  path.join(os.homedir(), '.cache/ms-playwright/chromium-1217/chrome-linux/chrome'),
];
const executablePath = cachedBrowsers.find((p) => fs.existsSync(p));
const gpuArgs = ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-frame-rate-limit', '--mute-audio'];

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    headless: true,
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: gpuArgs, ...(executablePath ? { executablePath } : {}) },
    trace: 'off',
    screenshot: 'off',
  },
  webServer: {
    command: 'pnpm preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
