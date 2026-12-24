/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e-production/editing.spec.ts
 * Purpose: The production designer edits and renders: an edit to an element's
 *          `x` in Monaco reaches the canvas in the next frame, with no test
 *          hook in the page. It also checks the hooks really are absent.
 * Description: Only what a user can do and see: the explorer, the Monaco
 *              editor's own text, keys, and the canvas's pixels and frame
 *              attributes. Double-clicking the value's token on row0's line
 *              selects the number; the test types only once it is selected.
 *              Without a toolchain row0 is a placeholder drawn at its
 *              rectangle, so moving it moves pixels.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from '../e2e/support/design-session';
import { canvasPixels, frameInfo, nextFrames, openFile } from '../e2e/support/shell';

const SCREEN = 'screens/screen_departures.xml';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// selectValue
// Double-clicks a quoted value's token and returns once its text is really
// selected, so a key pressed next replaces it. Monaco decides for itself what
// a double click is: two presses it handles within 400 ms. On a busy runner
// the second can arrive later, which leaves a caret inside the number and
// nothing selected, however long one waits. So this double-clicks again, after
// a wait that outlasts those 400 ms: sooner, Monaco would count a third click
// and select the whole line.
//   token — the token, quotes included; the selection must be narrower than it
async function selectValue(page: Page, token: Locator): Promise<void> {
  const width = (await token.boundingBox())?.width ?? 0;
  const selected = () =>
    page.locator('.selected-text').evaluateAll((parts) => parts.reduce((sum, part) => sum + part.getBoundingClientRect().width, 0));
  await expect(async () => {
    await token.dblclick();
    await expect
      .poll(async () => {
        const w = await selected();
        return w > 0 && w < width;
      }, { timeout: 1_000 })
      .toBe(true);
  }).toPass({ timeout: 15_000 });
}

test('the production build: editing x on row0 moves it on the canvas in the next frame, with no test hooks', async ({ page }) => {
  session = await startDesign({ build: 'production' });
  await page.goto(session.url);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  expect(await page.evaluate(() => '__u8g2gl' in window || '__u8g2glPerf' in window)).toBe(false);

  await openFile(page, SCREEN);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', /none|current|failed/, { timeout: 30_000 });
  await page.getByRole('button', { name: /live/ }).click(); // freeze: a still frame to compare

  // Select row0's x value, "32", by double-clicking its token in the editor.
  const line = page.locator('.view-line', { hasText: 'name="row0"' });
  await selectValue(page, line.locator('span', { hasText: /^"32"$/ }).first());
  await nextFrames(page, 2);
  const before = await frameInfo(page);
  const pixelsBefore = await canvasPixels(page);
  await page.keyboard.press('4');
  await nextFrames(page, 1);

  await expect(page.locator('.view-line', { hasText: 'name="row0"' })).toContainText('x="4"');
  const after = await frameInfo(page);
  expect(after.frame).toBeGreaterThan(before.frame);
  expect(after.stale).toBe(false);
  expect(await canvasPixels(page)).not.toBe(pixelsBefore);
});
