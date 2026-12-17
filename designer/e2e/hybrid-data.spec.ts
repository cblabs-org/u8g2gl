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
 *              second, as a set holding only that headline does. With Layout
 *              only the class is not run, so the rows are not applied either:
 *              its view's label is empty, and nothing is refused. Running the
 *              class needs the project's editor Wasm, so the Emscripten the
 *              CLI selects, and the test skips without it. It starts its own
 *              server.
 */

import { expect, test, type Page } from '@playwright/test';
import { LAYOUT_ONLY_KEY } from '../src/canvas/layout-only';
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

/** A set with two headlines for `news`. */
const TYPICAL = JSON.stringify(
  { u8g2gl_samples: 1, values: {}, rows: { [SCREEN]: { news: [{ text: 'Short' }, { text: 'A second headline' }] } } },
  null,
  2,
);

/** The Output line the canvas writes when the bridge refuses a set's rows. */
const ROWS_REFUSED = "the sample set's rows were not applied";

test('the canvas fills a layout + C++ widget’s rows from the sample set, and its class shows them', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({
    fixture: HYBRID_DATA_FIXTURE,
    toolchain: true,
    files: {
      'samples/typical.json': TYPICAL,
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

// newsFrame
// What the canvas shows of `news`, and how many times Output said the rows
// were refused, read in one go so a single poll waits for the whole state.
async function newsFrame(page: Page): Promise<{ stale: string | null; news: number; refused: number }> {
  return {
    stale: await page.locator('.canvas-frame').getAttribute('data-stale'),
    news: await litIn(page, NEWS),
    refused: await page.evaluate(
      (text) => (window as unknown as TestHandle).__u8g2gl.output.get().filter((line) => line.includes(text)).length,
      ROWS_REFUSED,
    ),
  };
}

test('Layout only on a fresh load applies none of a layout + C++ widget’s rows, and off fills them again', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: HYBRID_DATA_FIXTURE, toolchain: true, files: { 'samples/typical.json': TYPICAL } });
  // Layout only as this browser remembers it, so the very first frame is drawn with it on.
  await page.addInitScript((key) => localStorage.setItem(key, 'on'), LAYOUT_ONLY_KEY);
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const toggle = page.locator('.layout-only-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose('typical'));

  // --- Off: the class runs and shows the set's second headline ---
  await toggle.click();
  await expect.poll(async () => {
    const { stale, news, refused } = await newsFrame(page);
    return { stale, shown: news > 0, refused };
  }).toEqual({ stale: 'false', shown: true, refused: 0 });

  // --- On: the view's empty label, drawn with the set active and its rows not refused ---
  await toggle.click();
  await expect.poll(() => newsFrame(page)).toEqual({ stale: 'false', news: 0, refused: 0 });
});
