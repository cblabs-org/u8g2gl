/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/enum-subjects.spec.ts
 * Purpose: Enum subjects end to end (design_spec §8.1): the subjects table
 *          shows an enum subject's values and offers them as the choice of its
 *          initial value; a sample set's value is picked from them by name,
 *          and the canvas, which the editor Wasm sets by index, follows the
 *          pick; an enum subject is created and edited in the table as an
 *          int subject is; and a glyph whose bind_index is bound to it draws
 *          the value's glyph from its table, with glyphs, index and
 *          bind_index in the property panel.
 * Description: Against the real `u8g2gl design` on a copy of the CLI's
 *              `enum-project` fixture, whose `rain_note` label is shown only
 *              while `weather` is `rain`. It draws built-in widgets only, so
 *              the canvas needs no project Wasm and no Emscripten. A hidden
 *              label draws nothing, so its box's lit pixels say whether the
 *              value reached the canvas.
 */

import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, litIn, openFile, openShell } from './support/shell';

/** The CLI's enum-subject generator fixture. */
const FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'enum-project');
const SCREEN = 'screens/screen_home.xml';
/** Where the rain note and the sky glyph draw, as the fixture places them. */
const RAIN_NOTE = { x: 0, y: 0, width: 60, height: 12 } as const;
const SKY = { x: 64, y: 44, width: 20, height: 20 } as const;
/** A set that starts on the initial value's own name. */
const WET = `${JSON.stringify({ u8g2gl_samples: 1, values: { weather: 'clear' }, rows: {} }, null, 2)}\n`;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// table, row
// globals.xml's subjects table, and one subject's row of it.
const table = (page: Page) => page.locator('.project-form[data-form-file="globals.xml"] table.subjects-table');
const row = (page: Page, name: string) => table(page).locator(`tr[data-subject="${name}"]`);

// choose
// Makes a set the canvas's active one, as the toolbar's switcher does.
async function choose(page: Page, name: string): Promise<void> {
  await page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(name), name);
}

test('a sample set’s enum value is picked by name in the subjects table, and the canvas follows it', async ({ page }) => {
  session = await startDesign({ fixture: FIXTURE, files: { 'samples/wet.json': WET } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await choose(page, 'wet');
  // clear: the note is hidden.
  await expect.poll(() => litIn(page, RAIN_NOTE)).toBe(0);

  // --- The table: the enum, its values, its initial value a choice of them ---
  await openFile(page, 'globals.xml');
  const weather = row(page, 'weather');
  await expect(weather.locator('[data-column="type"] .subject-type')).toHaveText('enum');
  await expect(weather.locator('.subject-values').getByRole('textbox', { name: 'values' })).toHaveValue('none,clear,partly_cloudy,rain');
  // Four values: a drop-down, as any enum field of more than three is.
  const initial = weather.locator('[data-column="value"]').getByRole('combobox', { name: 'value' });
  await expect(initial.locator('option')).toHaveText(['not set', 'none', 'clear', 'partly_cloudy', 'rain']);
  await expect(initial).toHaveValue('clear');
  // Two: a segmented choice.
  await expect(row(page, 'mode').locator('[data-column="value"]').getByRole('group', { name: 'value' }).getByRole('button')).toHaveText(['off', 'on']);

  // --- The set's value: a choice of the names, written by name ---
  const pick = weather.getByRole('combobox', { name: 'weather in wet' });
  await expect(pick.locator('option')).toHaveText(['clear (inherited)', 'none', 'clear', 'partly_cloudy', 'rain']);
  await pick.selectOption('rain');
  await expect
    .poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.textOf('samples/wet.json') ?? ''))
    .toContain('"weather": "rain"');

  // --- The canvas: set by index, so the note shows ---
  await openFile(page, SCREEN);
  await expect.poll(() => litIn(page, RAIN_NOTE)).toBeGreaterThan(0);
});

test('an enum subject is created in the table with two values, and its initial value is chosen from them', async ({ page }) => {
  session = await startDesign({ fixture: FIXTURE });
  await openShell(page, session.url);
  await openFile(page, 'globals.xml');
  await page.locator('.project-form[data-form-file="globals.xml"] .form-add').getByRole('button', { name: '+ Enum subject' }).click();
  await expect.poll(() => bufferText(page, 'globals.xml')).toContain('<enum name="subject_1" values="off,on" />');

  const created = row(page, 'subject_1');
  await expect(created.locator('[data-column="type"] .subject-type')).toHaveText('enum');
  await created.locator('[data-column="value"]').getByRole('button', { name: 'on' }).click();
  await expect.poll(() => bufferText(page, 'globals.xml')).toContain('<enum name="subject_1" values="off,on" value="on" />');
});

test('a glyph bound to an enum draws its value’s glyph from the table and follows the sample set; the panel shows glyphs, index and bind_index', async ({ page }) => {
  const set = (weather: string): string => `${JSON.stringify({ u8g2gl_samples: 1, values: { weather }, rows: {} }, null, 2)}\n`;
  session = await startDesign({ fixture: FIXTURE, files: { 'samples/rain.json': set('rain'), 'samples/none.json': set('none') } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);

  // --- The canvas: the table's glyph at the value's index; none is a space ---
  await choose(page, 'rain');
  await expect.poll(() => litIn(page, SKY)).toBeGreaterThan(0);
  const rain = await litIn(page, SKY);
  await choose(page, 'none');
  await expect.poll(() => litIn(page, SKY)).toBe(0);
  await choose(page, 'rain');
  await expect.poll(() => litIn(page, SKY)).toBe(rain);

  // --- The panel: the table, the index and its binding ---
  await clickCanvas(page, SKY.x + SKY.width / 2, SKY.y + SKY.height / 2);
  const panel = page.getByRole('complementary', { name: 'Properties' });
  await expect(panel.locator('.panel-title')).toHaveText('u8g2gl_glyph');
  await expect(panel.locator('[data-field="glyphs"]')).toHaveCount(1);
  await expect(panel.locator('[data-field="index"]')).toHaveCount(1);
  await expect(panel.locator('[data-field="bind_index"]').getByRole('combobox', { name: 'bind_index' })).toHaveValue('weather');
});
