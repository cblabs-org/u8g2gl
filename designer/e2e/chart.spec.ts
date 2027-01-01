/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/chart.spec.ts
 * Purpose: A chart built in the designer alone: dropped from the Palette, its
 *          series declared from its binding and filled with a wave, then drawn
 *          as a line, bars and a trace, with each kind's own fields shown and
 *          the others' not. No XML is typed.
 * Description: A copy of the departures project with one empty screen, on the
 *              canvas the package ships.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';
import { viewButton } from './support/side-bar';

const SCREEN = 'screens/screen_weather.xml';
const SCREEN_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="weather">
    <view>
    </view>
</screen>
`;
/** Where the chart is dropped, at the size it starts with. */
const CHART = { x: 4, y: 4, width: 60, height: 30 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** One field of the selected element. */
const field = (page: Page, name: string) =>
  page.getByRole('complementary', { name: 'Properties' }).locator(`[data-field="${name}"]`);

test('a chart is dropped, given a series and a wave, and switched between its three kinds with no XML typed', async ({ page }) => {
  session = await startDesign({ files: { [SCREEN]: SCREEN_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');

  // --- Dropped: a line, with nothing to draw yet ---
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_chart', CHART.x, CHART.y);
  await expect(page.locator('.panel-subtitle')).toHaveText('chart_1');
  expect(await bufferText(page, SCREEN)).toContain('type="line"');
  expect(await litIn(page, CHART)).toBe(0);

  // --- Only what a line on a fixed scale uses is offered ---
  for (const name of ['scale', 'min_value', 'max_value', 'show_range', 'grid_lines']) await expect(field(page, name), name).toBeVisible();
  for (const name of ['bar_gap', 'peaks', 'peak_fall_px_per_sec', 'smallest_range', 'decimals']) await expect(field(page, name), name).toHaveCount(0);

  // --- Its series, declared from the binding ---
  const binding = field(page, 'bind_series');
  await binding.getByRole('button', { name: /Declare a subject/ }).click();
  await binding.getByRole('textbox', { name: 'Subject name' }).fill('outside');
  await binding.getByRole('textbox', { name: 'Length' }).fill('24');
  await binding.getByRole('button', { name: 'Declare', exact: true }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('bind_series="outside"');

  // --- Filled: the conventional sets have a wave ---
  await viewButton(page, 'Data').click();
  await page.getByRole('complementary', { name: 'Data', exact: true }).getByRole('button', { name: 'Create the conventional sets' }).click();
  await expect.poll(() => litIn(page, CHART)).toBeGreaterThan(CHART.width);
  const line = await litIn(page, CHART);

  // --- Bars: their own fields come, and far more is lit ---
  await field(page, 'type').getByRole('button', { name: 'bar', exact: true }).click();
  await expect.poll(() => litIn(page, CHART)).toBeGreaterThan(line * 2);
  await expect(field(page, 'bar_gap')).toBeVisible();
  await expect(field(page, 'peak_fall_px_per_sec')).toHaveCount(0);
  await field(page, 'peaks').getByRole('switch').click();
  await expect(field(page, 'peak_fall_px_per_sec')).toBeVisible();

  // --- A trace: what is written and does nothing now stays, with a warning, to be removed ---
  await field(page, 'type').getByRole('button', { name: 'trace', exact: true }).click();
  await expect.poll(() => litIn(page, CHART)).toBeLessThan(line * 2);
  await expect(field(page, 'bar_gap')).toHaveCount(0);
  await expect(field(page, 'peaks').locator('.field-problem')).toContainText('used only when type is bar');
  expect(await litIn(page, CHART)).toBeGreaterThan(20);

  // --- An automatic scale has a field of its own ---
  await field(page, 'scale').getByRole('button', { name: 'auto', exact: true }).click();
  await expect(field(page, 'smallest_range')).toBeVisible();
});
