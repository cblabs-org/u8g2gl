/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/status-icons.spec.ts
 * Purpose: A battery and a signal built in the designer alone: dropped from the
 *          Palette, set through their fields, and seen to change on the canvas.
 *          No XML is typed.
 * Description: A copy of the departures project with one empty screen, on the
 *              canvas the package ships.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_weather.xml';
const SCREEN_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="weather">
    <view>
    </view>
</screen>
`;
/** Where each is dropped, at the size it starts with. */
const BATTERY = { x: 4, y: 4, width: 16, height: 9 };
const SIGNAL = { x: 40, y: 4, width: 16, height: 12 };
const SPINNER = { x: 80, y: 4, width: 16, height: 16 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** One field of the selected element. */
const field = (page: Page, name: string) =>
  page.getByRole('complementary', { name: 'Properties' }).locator(`[data-field="${name}"]`);

test('a battery and a signal are dropped and set through their fields with no XML typed', async ({ page }) => {
  session = await startDesign({ files: { [SCREEN]: SCREEN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  // --- A battery: an outline and a question mark, then filled ---
  await dropTag(page, 'u8g2gl_battery', BATTERY.x, BATTERY.y);
  await expect(page.locator('.panel-subtitle')).toHaveText('battery_1');
  await expect.poll(() => litIn(page, BATTERY)).toBeGreaterThan(40);
  const unknown = await litIn(page, BATTERY);
  const value = field(page, 'value').getByRole('textbox');
  await value.fill('100');
  await value.press('Enter');
  await expect.poll(() => litIn(page, BATTERY)).toBeGreaterThan(unknown + 30);
  const full = await litIn(page, BATTERY);
  await field(page, 'charging').getByRole('switch').click();
  await expect.poll(() => litIn(page, BATTERY)).toBeLessThan(full);
  for (const name of ['low_value', 'orientation', 'bind_value', 'bind_charging']) await expect(field(page, name), name).toBeVisible();

  // --- A signal: a fan with nothing known, then full, then bars ---
  await dropTag(page, 'u8g2gl_signal', SIGNAL.x, SIGNAL.y);
  await expect(page.locator('.panel-subtitle')).toHaveText('signal_1');
  expect(await bufferText(page, SCREEN)).toContain('type="wifi"');
  const strength = field(page, 'value').getByRole('textbox');
  await strength.fill('-90');
  await strength.press('Enter');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('value="-90"');
  const weakest = await litIn(page, SIGNAL);
  await strength.fill('-50');
  await strength.press('Enter');
  await expect.poll(() => litIn(page, SIGNAL)).toBeGreaterThan(weakest + 20);
  const fan = await litIn(page, SIGNAL);
  await field(page, 'type').getByRole('button', { name: 'bars', exact: true }).click();
  await expect.poll(() => litIn(page, SIGNAL)).not.toBe(fan);
  expect(await bufferText(page, SCREEN)).toContain('type="bars"');
});

test('a spinner is dropped, turns on the canvas, and is set through its fields', async ({ page }) => {
  session = await startDesign({ files: { [SCREEN]: SCREEN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  // --- Dropped, it turns: the top half is now the heavier, now the lighter ---
  // Looked at faster than it steps: once a second would always find the same step.
  await dropTag(page, 'u8g2gl_spinner', SPINNER.x, SPINNER.y);
  await expect(page.locator('.panel-subtitle')).toHaveText('spinner_1');
  expect(await bufferText(page, SCREEN)).toContain('type="dots"');
  const top = { ...SPINNER, height: 8 };
  await expect.poll(() => litIn(page, top), { intervals: [90] }).toBeGreaterThan(25);
  await expect.poll(() => litIn(page, top), { intervals: [90] }).toBeLessThan(15);

  // --- Frozen, it stands at its first step ---
  await page.getByRole('button', { name: /live/ }).click();
  await expect.poll(() => litIn(page, top)).toBe(28);
  await page.waitForTimeout(300);
  expect(await litIn(page, top)).toBe(28);

  // --- An arc, and slower, with no XML typed ---
  await field(page, 'type').getByRole('button', { name: 'arc', exact: true }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('type="arc"');
  await expect.poll(() => litIn(page, SPINNER)).toBeGreaterThan(50);
  const turn = field(page, 'turn_duration_ms').getByRole('textbox');
  await turn.fill('3000');
  await turn.press('Enter');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('turn_duration_ms="3000"');
});
