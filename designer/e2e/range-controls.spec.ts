/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/range-controls.spec.ts
 * Purpose: A slider and a number stepper built and worked in the designer
 *          alone: dropped from the Palette, given a range, bound to one int
 *          subject and put in the ring, then adjusted in the input preview,
 *          where a step on either moves both. And a range the wrong way round
 *          is a problem on its own row.
 * Description: A copy of the departures project with one screen and an int
 *              subject added; nothing is typed as XML.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SETTINGS = 'screens/screen_settings.xml';
const SETTINGS_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="settings">
    <view>
        <u8g2gl_label name="full" x="0" y="50" width="60" height="12" font="u8g2_font_6x10_mr" text="Full">
            <bind_flag_if_not_eq subject="level" ref_value="2" flag="hidden" />
        </u8g2gl_label>
    </view>
</screen>
`;
const GLOBALS_TEXT = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
  '    <subjects>\n',
  '    <subjects>\n        <int name="level" value="0" />\n',
);
/** Where the label is drawn, once the level is at its highest. */
const FULL = { x: 0, y: 50, width: 60, height: 12 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
/** The input preview's state, on the toolbar. */
const previewState = (page: Page) => page.locator('.input-preview-state');

/** Writes a field of the selected element, as someone typing in it does. */
async function setField(page: Page, name: string, value: string): Promise<void> {
  const field = panel(page).locator(`[data-field="${name}"]`).locator('input').first();
  await field.fill(value);
  await field.press('Enter');
}

/** Presses one of the preview's buttons. */
async function send(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name, exact: true }).click();
}

test('a slider and a number stepper are dropped, given a range, bound and adjusted with no XML typed @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SETTINGS]: SETTINGS_TEXT, 'globals.xml': GLOBALS_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SETTINGS);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');

  // --- Each dropped, given a range and bound from its panel ---
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  for (const [kind, y] of [['slider', 2], ['spinbox', 22]] as const) {
    await dropTag(page, `u8g2gl_${kind}`, 4, y);
    await expect(panel(page).locator('.panel-subtitle')).toHaveText(`${kind}_1`);
    await setField(page, 'max_value', '2');
    await panel(page).getByRole('combobox', { name: 'bind_value' }).selectOption('level');
    expect(await bufferText(page, SETTINGS)).toMatch(new RegExp(`<u8g2gl_${kind} name="${kind}_1"[^>]* max_value="2"`));
    expect(await bufferText(page, SETTINGS)).toMatch(new RegExp(`<u8g2gl_${kind} name="${kind}_1"[^>]* bind_value="level"`));
  }

  // --- A range the wrong way round is a problem where it was written ---
  await setField(page, 'max_value', '-1');
  await expect(panel(page).locator('[data-field="max_value"] .field-problem')).toContainText('nothing to choose between');
  await setField(page, 'max_value', '2');
  await expect(panel(page).locator('.field-problem')).toHaveCount(0);

  // --- In the ring, where neither needs an event ---
  await page.keyboard.press('Escape');
  await page.locator('.canvas-frame').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('Escape');
  const ring = panel(page).locator('[data-section="focus-ring"]');
  for (const name of ['slider_1', 'spinbox_1']) {
    await ring.getByRole('combobox', { name: 'Element to add to the ring' }).selectOption(name);
    await ring.getByRole('button', { name: 'Add to ring' }).click();
    await expect(ring.locator(`[data-member="${name}"]`)).toBeVisible();
    await expect(ring.locator(`[data-member="${name}"] .field-problem`)).toHaveCount(0);
  }

  // --- Adjusted in the preview: a step on either is the subject's, and an end holds ---
  await expect.poll(() => litIn(page, FULL)).toBe(0);
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  await expect(previewState(page)).toContainText('focus: slider_1');
  await send(page, 'Press');
  await expect(previewState(page)).toContainText('adjusting: slider_1');
  await send(page, 'Next');
  expect(await litIn(page, FULL)).toBe(0);
  await send(page, 'Press');
  await send(page, 'Next');
  await expect(previewState(page)).toContainText('focus: spinbox_1');
  await send(page, 'Press');
  for (let step = 0; step < 3; step += 1) await send(page, 'Next');
  await expect(previewState(page)).toContainText('adjusting: spinbox_1');
  await expect.poll(() => litIn(page, FULL)).toBeGreaterThan(0);
  await send(page, 'Previous');
  await expect.poll(() => litIn(page, FULL)).toBe(0);
});
