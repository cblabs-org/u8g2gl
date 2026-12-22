/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/playwright.config.ts
 * Purpose: The designer's end-to-end suite against the real `u8g2gl design`,
 *          the end-to-end test build of the designer (`npm run build:e2e`) and
 *          a real browser. Served mode must need nothing Chromium-only, so the
 *          editing test also runs in Firefox and WebKit, Safari's engine.
 *          The scenario tests (`e2e/scenarios/`, S-1) are a project of their
 *          own, `scenarios`: real projects built from nothing through the UI
 *          alone, run by `npm run test:scenarios` and their own CI job, never
 *          by `npm run test:e2e`, which names its three projects.
 * Description: Headless always: no window opens on the desktop. One worker,
 *              because the keystroke latency test measures milliseconds and must
 *              not share the machine with another test's browser. Chromium runs
 *              every test; Firefox and WebKit run those tagged `@cross-browser`.
 *              Each test starts and stops its own server (`e2e/support/`).
 *              A tutorial-shot run launches the scenarios' Chromium with
 *              deterministic-raster flags (D-1 WO3).
 *
 * Exports:
 * - default: The configuration
 */

import { defineConfig, devices } from '@playwright/test';

// D-1 WO3: tutorial shots (`U8G2GL_TUTORIAL_SHOTS=1`) must be byte-identical
// from run to run, so the regenerated images in docs/tutorials/img/ change
// only when the designer does. Chromium's GPU and threaded rasterisers shift a
// few anti-aliased pixels between runs; these flags make it rasterise in one
// deterministic pass. Only shot runs get them: normal runs and CI stay as
// they were.
const TUTORIAL_RASTER_ARGS = process.env.U8G2GL_TUTORIAL_SHOTS === '1'
  ? [
      '--disable-gpu',
      '--disable-gpu-rasterization',
      '--num-raster-threads=1',
      '--disable-partial-raster',
      '--run-all-compositor-stages-before-draw',
      '--disable-threaded-animation',
      '--disable-checker-imaging',
      '--disable-lcd-text',
      '--force-color-profile=srgb',
    ]
  : [];

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { headless: true, viewport: { width: 1400, height: 820 }, trace: 'retain-on-failure' },
  projects: [
    // The scenarios are `*.scenario.ts`, which the `*.spec.ts` match leaves
    // out; the ignore says so outright, so a spec put there by mistake is not
    // run twice.
    { name: 'chromium', testIgnore: 'scenarios/**', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 820 } } },
    { name: 'firefox', testIgnore: 'scenarios/**', grep: /@cross-browser/, use: { ...devices['Desktop Firefox'], viewport: { width: 1400, height: 820 } } },
    { name: 'webkit', testIgnore: 'scenarios/**', grep: /@cross-browser/, use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 820 } } },
    {
      name: 'scenarios',
      testDir: './e2e/scenarios',
      testMatch: '**/*.scenario.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1400, height: 820 },
        launchOptions: { args: TUTORIAL_RASTER_ARGS },
      },
    },
  ],
});
