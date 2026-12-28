/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/playwright.accounts.config.ts
 * Purpose: The accounts suite (`npm run test:accounts`): the real sign-in
 *          library against Google's emulators, in all three engines.
 * Description: `scripts/accounts-emulators.mjs` starts the emulators and then
 *              this. It runs `dist-static-e2e/` (`npm run build:static-e2e`),
 *              the one static build that can be pointed at an emulator. One
 *              worker, because the tests share the emulators' one set of
 *              accounts. It needs the network: the library fetches Google's
 *              loader from apis.google.com even with an emulator.
 *
 * Exports:
 * - default: The configuration
 */

import { defineConfig, devices } from '@playwright/test';

/** Where the build is served: loopback only, on a fixed port. */
const PORT = Number(process.env.U8G2GL_ACCOUNTS_PORT ?? 5442);

const viewport = { width: 1400, height: 820 };

export default defineConfig({
  testDir: './e2e/accounts',
  testMatch: '**/*.emulator.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: 'test-results/accounts.json' }]],
  outputDir: 'test-results/accounts',
  use: { headless: true, baseURL: `http://127.0.0.1:${PORT}/`, viewport, trace: 'retain-on-failure' },
  webServer: {
    command: `npx vite preview --mode static-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } },
  ],
});
