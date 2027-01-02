/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/playwright.online.config.ts
 * Purpose: Tutorials 1 to 3 followed in the online designer (H-1 H9b): the
 *          same scenario files as `test:scenarios`, step for step, starting
 *          from the hosted demo's empty project with no server and no
 *          toolchain, and ending with the zip a visitor downloads, held to the
 *          same committed project and final frames. It is what lets a tutorial
 *          say "In your browser".
 * Description: Runs against `dist-static-e2e/` (`npm run build:static-e2e`),
 *              the static designer with the read-only test hook the scenarios
 *              check milestones with. Tutorial 4's scenario needs C++ and the
 *              console scenario has no tutorial, so neither runs here. The
 *              worker processes read `U8G2GL_SCENARIO_ONLINE` (scenario-read.ts).
 *              Tutorial images come from the served run alone.
 *
 * Exports:
 * - default: The configuration
 */

import { defineConfig, devices } from '@playwright/test';

process.env.U8G2GL_SCENARIO_ONLINE = '1';

/** Where the build is served: loopback only, on a fixed port. */
const PORT = Number(process.env.U8G2GL_ONLINE_PORT ?? 5441);

export default defineConfig({
  testDir: './e2e/scenarios',
  testMatch: ['smoke.scenario.ts', 'departures.scenario.ts', 'settings.scenario.ts', 'question.scenario.ts'],
  workers: 3,
  fullyParallel: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/online.json' }]],
  outputDir: 'test-results/online',
  use: { ...devices['Desktop Chrome'], headless: true, baseURL: `http://127.0.0.1:${PORT}/`, viewport: { width: 1400, height: 820 }, trace: 'retain-on-failure' },
  webServer: {
    command: `npx vite preview --mode static-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
