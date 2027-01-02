/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/gauge.spec.ts
 * Purpose: A gauge built in the designer alone: dropped from the Palette, given
 *          each of its three styles by its button, and set to a value in a
 *          range. And a progress bar given a range of its own. Its round
 *          handles are test/unit/arc-handles.test.ts's.
 * Description: A copy of the departures project with one empty screen added;
 *              nothing is typed as XML. What is drawn is checked by which
 *              pixels light, since each style lights its own.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const DIAL = 'screens/screen_dial.xml';
const DIAL_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="dial">
    <view>
    </view>
</screen>
`;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });

/** Writes a field of the selected element, as someone typing in it does. */
async function setField(page: Page, name: string, value: string): Promise<void> {
  const field = panel(page).locator(`[data-field="${name}"]`).locator('input').first();
  await field.fill(value);
  await field.press('Enter');
}

/** Opens the added screen on the live canvas, with the Palette showing. */
async function openDial(page: Page): Promise<void> {
  session = await startDesign({ files: { [DIAL]: DIAL_TEXT } });
  await openShell(page, session.url);
  await openFile(page, DIAL);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
}

test('a gauge is dropped, drawn in each of its three styles and given a value, with no XML typed @cross-browser', async ({ page }) => {
  await openDial(page);
  await dropTag(page, 'u8g2gl_gauge', 2, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('gauge_1');
  for (const [name, value] of [['x', '0'], ['y', '0'], ['width', '41'], ['height', '41']] as const) await setField(page, name, value);
  const box = { x: 0, y: 0, width: 41, height: 41 };
  // The middle of the dial: the hub and the needle's root, which an arc leaves empty.
  const middle = { x: 16, y: 16, width: 9, height: 9 };
  const style = panel(page).locator('[data-field="gauge_style"]');

  // --- Each style lights its own pixels ---
  await expect.poll(() => litIn(page, middle)).toBeGreaterThan(9);
  const needle = await litIn(page, middle);
  await style.getByRole('button', { name: 'line', exact: true }).click();
  await expect.poll(() => litIn(page, middle)).toBeLessThan(needle);
  await style.getByRole('button', { name: 'arc', exact: true }).click();
  await expect.poll(() => litIn(page, middle)).toBe(0);
  expect(await bufferText(page, DIAL)).toMatch(/<u8g2gl_gauge name="gauge_1"[^>]* gauge_style="arc"/);

  // --- A higher value fills more of the arc, in a range of its own ---
  const empty = await litIn(page, box);
  await setField(page, 'max_value', '5000');
  await setField(page, 'value', '5000');
  await expect.poll(() => litIn(page, box)).toBeGreaterThan(empty);
  const full = await litIn(page, box);
  await setField(page, 'value', '2500');
  await expect.poll(() => litIn(page, box)).toBeLessThan(full);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('a progress bar takes a range, and a value outside it is a problem on its row', async ({ page }) => {
  await openDial(page);
  await dropTag(page, 'u8g2gl_progress_bar', 2, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('progress_bar_1');
  for (const [name, value] of [['x', '0'], ['y', '0'], ['width', '62'], ['height', '10']] as const) await setField(page, name, value);
  const box = { x: 0, y: 0, width: 62, height: 10 };
  // Its border at that size, and nothing inside it.
  await expect.poll(() => litIn(page, box)).toBe(2 * 62 + 2 * 8);
  const empty = await litIn(page, box);

  await setField(page, 'max_value', '2000');
  await setField(page, 'value', '1000');
  await expect.poll(() => litIn(page, box)).toBeGreaterThan(empty);
  const half = await litIn(page, box);
  await setField(page, 'value', '2000');
  await expect.poll(() => litIn(page, box)).toBeGreaterThan(half);

  await setField(page, 'value', '2001');
  await expect(panel(page).getByText(/is 2001, outside its range, 0 to 2000/).first()).toBeVisible();
});
