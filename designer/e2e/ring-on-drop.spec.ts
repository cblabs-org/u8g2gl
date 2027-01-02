/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/ring-on-drop.spec.ts
 * Purpose: A control and its focus ring without knowing that there is one
 *          (ui_spec §9.6, §12): dropped, it joins; its own switch takes it
 *          out; the preview of a screen with no ring says so and can make
 *          one; and deleted, it takes its place with it. A selector shows its
 *          arrows while it is selected, and not otherwise.
 * Description: A copy of the departures project with an empty screen added.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_blank.xml';
const BLANK = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="blank">\n    <view>\n    </view>\n</screen>\n';
/** The right end of a selector dropped at (20, 20), where only an arrow is drawn. */
const ARROW = { x: 72, y: 18, width: 10, height: 16 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });

test('a dropped control is in the focus ring, has a switch for it, and shows its arrows while selected @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SCREEN]: BLANK } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);

  // --- Dropped: in the ring, its arrow on show, gone once nothing is selected ---
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_selector', 20, 20);
  await expect.poll(() => bufferText(page, SCREEN)).toMatch(/<focus_ring wrap="true">\s*<focus name="selector_1" \/>\s*<\/focus_ring>/);
  await expect.poll(() => litIn(page, ARROW)).toBeGreaterThan(0);
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('Escape');
  await expect.poll(() => litIn(page, ARROW)).toBe(0);

  // --- One undo takes back both; redo brings back both ---
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => bufferText(page, SCREEN)).not.toMatch(/selector|focus/);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<focus name="selector_1" />');

  // --- Its own switch takes it out; the preview then says why it does nothing, and mends it ---
  await page.keyboard.press('ControlOrMeta+a');
  const own = panel(page).getByRole('checkbox', { name: 'In the focus ring' });
  await expect(own).toBeChecked();
  await own.click();
  await expect(own).not.toBeChecked();
  await expect.poll(() => bufferText(page, SCREEN)).not.toContain('focus');
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  const state = page.locator('.input-preview-state');
  await expect(state).toHaveText('this screen has no focus ring, so input does nothing');
  await page.getByRole('button', { name: 'Add its controls' }).click();
  await expect(state).toHaveAttribute('data-focused', 'selector_1');
  await page.getByRole('button', { name: '◎ Stop preview' }).click();

  // --- Deleted, it leaves no name behind in the ring ---
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await expect.poll(() => bufferText(page, SCREEN)).not.toMatch(/selector|focus/);
});
