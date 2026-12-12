/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/child-events.spec.ts
 * Purpose: Child events for C++ extensions on the designer canvas (design_spec
 *          "Child events for C++ extensions"): the canvas runs a layout + C++
 *          widget's class, and the class hears a child event and reacts, with
 *          no screen activated and no input preview. Layout only, which runs
 *          no class, never shows the reaction.
 * Description: The generator's events fixture: `wd_ticker`, whose class shows
 *              its designed-hidden marker on the first SCROLL_CYCLE of a label
 *              nested in a container of its <view>. Drawing the class needs
 *              the project's editor Wasm, so the Emscripten the CLI selects,
 *              and the test skips without it. It starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { EVENTS_FIXTURE, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { litIn, nextFrames, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_home.xml';
/** Where the ticker's marker is drawn on the home screen, when it is drawn. */
const MARKER = { x: 0, y: 16, width: 80, height: 12 };
/** The message's initial delay and dwell, so a few cycles' worth of time. */
const SEVERAL_CYCLES_MS = 200 + 4 * 300;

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

test('the canvas runs a class that hears its nested label’s scroll cycle and shows its marker; Layout only never does', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: EVENTS_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const toggle = page.locator('.layout-only-toggle');

  // --- The class runs: once the message has cycled, its marker is drawn ---
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => litIn(page, MARKER), { timeout: 20_000 }).toBeGreaterThan(0);

  // --- Layout only: the marker as designed, hidden, however long it runs ---
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => litIn(page, MARKER)).toBe(0);
  await page.waitForTimeout(SEVERAL_CYCLES_MS);
  await nextFrames(page, 2);
  expect(await litIn(page, MARKER)).toBe(0);

  // --- The class again: it hears the cycles of the rebuilt screen ---
  await toggle.click();
  await expect.poll(() => litIn(page, MARKER), { timeout: 20_000 }).toBeGreaterThan(0);
});
