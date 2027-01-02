/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/wrapped-text.spec.ts
 * Purpose: A paragraph typed, wrapped and resized in the designer alone: a
 *          label dropped from the Palette, set to wrap in the Properties panel,
 *          given a line break, a limit and another width.
 * Description: A copy of the departures project with one empty screen added;
 *              nothing is typed as XML. The exact pixels are
 *              test/test_wrapped_text.cpp's; here, which lines of the box light
 *              says how many there are.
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

/** A field's text box, of one line or several. */
const box = (page: Page, name: string) => panel(page).locator(`[data-field="${name}"]`).getByRole('textbox').first();

/** Writes a field of the selected element, as someone typing in it does. */
async function setField(page: Page, name: string, value: string): Promise<void> {
  await box(page, name).fill(value);
  await box(page, name).press('Enter');
}

test('a paragraph is typed, wrapped and resized from the panel @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SIGN]: SIGN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SIGN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_label', 2, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('label_1');
  for (const [name, value] of [['x', '0'], ['y', '0'], ['width', '60'], ['height', '60'], ['text', 'HHHHHH HHHHHH']] as const) {
    await setField(page, name, value);
  }
  await panel(page).getByRole('combobox', { name: 'valign' }).or(panel(page).locator('[data-field="valign"]').getByRole('button', { name: 'top', exact: true })).first().click();

  // --- One line until it wraps, then two ---
  const upper = { x: 0, y: 0, width: 60, height: 10 };
  const lower = { x: 0, y: 16, width: 60, height: 44 };
  await expect.poll(() => litIn(page, upper)).toBeGreaterThan(0);
  expect(await litIn(page, lower)).toBe(0);
  await expect(panel(page).locator('[data-field="text"] textarea')).toHaveCount(0);
  await panel(page).getByRole('combobox', { name: 'long_mode' }).selectOption('wrap');
  await expect.poll(() => litIn(page, lower)).toBeGreaterThan(0);
  const two = await litIn(page, lower);

  // --- Shift+Enter starts a line; Enter keeps the text ---
  await box(page, 'text').focus();
  await box(page, 'text').evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(area.value.length, area.value.length));
  await box(page, 'text').press('Shift+Enter');
  await box(page, 'text').pressSequentially('HHH');
  await box(page, 'text').press('Enter');
  await expect.poll(() => litIn(page, lower)).toBeGreaterThan(two);
  expect(await bufferText(page, SIGN)).toContain('text="HHHHHH HHHHHH&#10;HHH"');
  await expect(box(page, 'text')).toHaveValue('HHHHHH HHHHHH\nHHH');

  // --- A limit, and no limit in a box wide enough for both words ---
  await setField(page, 'max_lines', '1');
  await expect.poll(() => litIn(page, lower)).toBe(0);
  await setField(page, 'max_lines', '0');
  await expect.poll(() => litIn(page, lower)).toBeGreaterThan(two);
  await setField(page, 'width', '120');
  await expect.poll(() => litIn(page, { x: 60, y: 0, width: 60, height: 10 })).toBeGreaterThan(0);
});
