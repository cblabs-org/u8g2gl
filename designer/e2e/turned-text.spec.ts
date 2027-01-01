/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/turned-text.spec.ts
 * Purpose: A vertical title and a large number made in the designer alone: a
 *          label dropped from the Palette, turned and enlarged from the
 *          Properties panel, and moved.
 * Description: A copy of the departures project with one empty screen added;
 *              nothing is typed as XML. The exact pixels are
 *              test/test_turned_text.cpp's; here, which part of the box lights
 *              says which way the text runs.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SIGN = 'screens/screen_sign.xml';
const SIGN_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="sign">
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

/** Chooses a turn from its list. */
async function turn(page: Page, degrees: string): Promise<void> {
  await panel(page).getByRole('combobox', { name: 'rotation' }).selectOption(degrees);
}

/** Presses the button for twice the size. */
async function enlarge(page: Page): Promise<void> {
  await panel(page).locator('[data-field="scale"]').getByRole('button', { name: '2', exact: true }).click();
}

test('a label is turned and enlarged from the panel and moved @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SIGN]: SIGN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SIGN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_label', 2, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('label_1');
  for (const [name, value] of [['x', '4'], ['y', '0'], ['width', '20'], ['height', '60'], ['text', 'ABC']] as const) {
    await setField(page, name, value);
  }

  // --- Level, the text is a line across the middle; the box's ends are dark ---
  const top = { x: 4, y: 0, width: 20, height: 20 };
  const bottom = { x: 4, y: 40, width: 20, height: 20 };
  const middle = { x: 4, y: 20, width: 20, height: 20 };
  await expect.poll(() => litIn(page, middle)).toBeGreaterThan(0);
  expect(await litIn(page, top)).toBe(0);
  expect(await litIn(page, bottom)).toBe(0);

  // --- Turned, it starts at the top, or at the bottom ---
  await turn(page, '90');
  await expect.poll(() => litIn(page, top)).toBeGreaterThan(0);
  await turn(page, '270');
  await expect.poll(() => litIn(page, bottom)).toBeGreaterThan(0);

  // --- Twice the size, its first letters light more of the same place ---
  const small = await litIn(page, bottom);
  await enlarge(page);
  await expect.poll(() => litIn(page, bottom)).toBeGreaterThan(small);
  expect(await bufferText(page, SIGN)).toMatch(/<u8g2gl_label name="label_1"[^>]* rotation="270"[^>]* scale="2"/);

  // --- Its box is the one on the screen, so it moves like any other ---
  const before = await litIn(page, { x: 4, y: 0, width: 20, height: 60 });
  await setField(page, 'x', '60');
  await expect.poll(() => litIn(page, { x: 60, y: 0, width: 20, height: 60 })).toBe(before);
  expect(await litIn(page, { x: 4, y: 0, width: 20, height: 60 })).toBe(0);
});

test('an icon is turned and enlarged in the same way', async ({ page }) => {
  session = await startDesign({ files: { [SIGN]: SIGN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SIGN);
  await page.getByRole('button', { name: /live/ }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_glyph', 2, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('glyph_1');
  for (const [name, value] of [['x', '0'], ['y', '0'], ['width', '40'], ['height', '40'], ['glyph', '65']] as const) await setField(page, name, value);
  const box = { x: 0, y: 0, width: 40, height: 40 };
  await expect.poll(() => litIn(page, box)).toBeGreaterThan(0);
  const level = await litIn(page, box);
  await enlarge(page);
  await expect.poll(() => litIn(page, box)).toBe(level * 4);
  await turn(page, '180');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect.poll(() => litIn(page, box)).toBe(level * 4);
});
