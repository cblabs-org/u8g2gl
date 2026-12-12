/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/hybrid-data.spec.ts
 * Purpose: Run-time data on a layout + C++ widget on the designer canvas
 *          (design_spec §6.5, ui_spec §11): the canvas fills a layout + C++
 *          widget's `<data>` rows from the active sample set, by name, as it
 *          fills a C++-only collection's, and the widget's class reads them
 *          and shows one in its view.
 * Description: The generator's hybrid-data fixture: `wd_headlines`, whose class
 *              shows the headline at `start_index` in its one label. `news`
 *              writes start_index="1", so a set with two headlines draws the
 *              second, as a set holding only that headline does. Running the class needs the project's editor Wasm, so
 *              the Emscripten the CLI selects, and the test skips without it.
 *              It starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { HYBRID_DATA_FIXTURE, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { litIn, openFile, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const SCREEN = 'screens/screen_home.xml';
/** Where `news` is drawn on the home screen. */
const NEWS = { x: 0, y: 0, width: 120, height: 12 };
/** Where `alerts` is drawn on the home screen. */
const ALERTS = { x: 0, y: 20, width: 120, height: 12 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// projectRenderer
// Waits until the project's editor Wasm is current, so its classes run.
async function projectRenderer(page: Page): Promise<void> {
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
}

test('the canvas fills a layout + C++ widget’s rows from the sample set, and its class shows them', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({
    fixture: HYBRID_DATA_FIXTURE,
    toolchain: true,
    files: {
      'samples/typical.json': JSON.stringify(
        {
          u8g2gl_samples: 1,
          values: {},
          rows: { [SCREEN]: { news: [{ text: 'Short' }, { text: 'A second headline' }] } },
        },
        null,
        2,
      ),
      // Its one headline is typical's second, which start_index wraps round to.
      'samples/one.json': JSON.stringify(
        { u8g2gl_samples: 1, values: {}, rows: { [SCREEN]: { news: [{ text: 'A second headline' }] } } },
        null,
        2,
      ),
    },
  });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);

  // --- The set's rows reach the class, which shows the second (start_index="1") ---
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose('typical'));
  await expect.poll(() => litIn(page, NEWS)).toBeGreaterThan(0);
  const withSecond = await litIn(page, NEWS);
  await expect.poll(() => litIn(page, ALERTS)).toBe(0);  // no rows for alerts: its label is empty

  // --- No set: no rows, so nothing shown ---
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(undefined));
  await expect.poll(() => litIn(page, NEWS)).toBe(0);

  // --- A set whose only headline is typical's second draws the same: typical showed its second row ---
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose('one'));
  await expect.poll(() => litIn(page, NEWS)).toBe(withSecond);
});
