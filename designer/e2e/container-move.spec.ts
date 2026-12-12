/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/container-move.spec.ts
 * Purpose: A moved container on the designer canvas (design_spec §7.2): the
 *          canvas runs a layout + C++ widget's class, the class moves a
 *          container of its <view>, and the container's contents follow it,
 *          including an element drawn without an object. Layout only, which
 *          runs no class, draws them where they were designed.
 * Description: The generator's container-move fixture: `wd_slider`, whose
 *              class moves its tray 20 right when its view is ready and 8
 *              down over its first ticks. The tray's `mark` is a line with no
 *              object, so it follows only because the canvas draws it from
 *              the tray's current corner. Drawing the class needs the
 *              project's editor Wasm, so the Emscripten the CLI selects, and
 *              the test skips without it. It starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { CONTAINER_MOVE_FIXTURE, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { litIn, nextFrames, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_home.xml';
/** The mark where the class leaves the tray: designed at (12, 35), moved by (20, 8). */
const MOVED_MARK = { x: 32, y: 43, width: 20, height: 1 };
/**
 * The mark where it was designed, short of x = 30, where the moved tray's own
 * border crosses that row.
 */
const DESIGNED_MARK = { x: 12, y: 35, width: 18, height: 1 };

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

test('the canvas draws a moved container’s drawn element where the class moved it; Layout only draws it as designed', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: CONTAINER_MOVE_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const toggle = page.locator('.layout-only-toggle');

  // --- The class runs: the mark is drawn in the moved tray, not where designed ---
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => litIn(page, MOVED_MARK), { timeout: 20_000 }).toBeGreaterThan(0);
  expect(await litIn(page, DESIGNED_MARK)).toBe(0);

  // --- Layout only: the mark as designed, however long it runs ---
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => litIn(page, DESIGNED_MARK)).toBeGreaterThan(0);
  await nextFrames(page, 12);
  expect(await litIn(page, MOVED_MARK)).toBe(0);

  // --- The class again: the rebuilt screen's tray moves, and the mark with it ---
  await toggle.click();
  await expect.poll(() => litIn(page, MOVED_MARK), { timeout: 20_000 }).toBeGreaterThan(0);
  expect(await litIn(page, DESIGNED_MARK)).toBe(0);
});
