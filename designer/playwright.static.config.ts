/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/playwright.static.config.ts
 * Purpose: The static designer's suite (`npm run test:static`): the build in
 *          `dist-static/`, served as plain files with no design server, in
 *          all three engines, as the hosted demo will be.
 * Description: Playwright starts `vite preview` on that directory, on port
 *              5440 of the loopback interface (U8G2GL_STATIC_PORT overrides it,
 *              for a worktree given another range), and stops it afterwards. The
 *              specs are `e2e/static/*.static.ts`, a suffix of their own so
 *              the served suite's `*.spec.ts` never picks them up. Build first:
 *              `npm run build:static`.
 *
 * Exports:
 * - default: The Playwright configuration
 */

import { defineConfig, devices } from '@playwright/test';

/** Where the static build is served: loopback only, on a fixed port. */
const PORT = Number(process.env.U8G2GL_STATIC_PORT ?? 5440);

export default defineConfig({
  testDir: './e2e/static',
  testMatch: '**/*.static.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  reporter: [['list'], ['json', { outputFile: 'test-results/static.json' }]],
  outputDir: 'test-results/static',
  use: { headless: true, baseURL: `http://127.0.0.1:${PORT}/`, viewport: { width: 1400, height: 820 }, trace: 'retain-on-failure' },
  webServer: {
    command: `npx vite preview --mode static --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 820 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1400, height: 820 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 820 } } },
  ],
});
