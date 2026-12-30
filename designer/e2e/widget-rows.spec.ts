/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-rows.spec.ts
 * Purpose: Collection rows in a widget's preview (ui_spec §7.2), from the
 *          panels alone: rows added to a saved frame in the panel's rows
 *          editor are drawn at once and written by Update; a usage frame
 *          draws the active sample set's rows for its instance, as its screen
 *          does; and rows and values edited faster than the panel redraws are
 *          all kept.
 * Description: The departures project. `wd_train_formation` is a C++
 *              collection that draws nothing without rows; `wd_service_list`
 *              is used on the departures screen as `services`. C++ widgets are
 *              drawn only by the project's editor Wasm, so the tests that
 *              look at what is drawn need Emscripten 5.0.3 (u8g2gl toolchain status)
 *              and skip without it. Each test starts its own server.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { toolchainAvailable, startDesign, type DesignSession } from './support/design-session';
import { holdFrames, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const FORMATION = 'widgets/wd_train_formation/wd_train_formation.xml';
const LIST = 'widgets/wd_service_list/wd_service_list.xml';
const PREVIEWS = 'samples/widget-previews.json';

let session: DesignSession | undefined;

test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// projectRenderer
// Waits until the project's editor Wasm is current, so its C++ widgets draw.
async function projectRenderer(page: Page): Promise<void> {
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
}

// read
// A project file's text, from the running session.
function read(path: string): string {
  if (session === undefined) throw new Error('no session');
  return session.read(path);
}

// lit
// How many pixels the canvas's frame lights.
async function lit(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().lit);
}

test('rows added to a saved frame in the panel are drawn at once, and Update writes them', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({
    toolchain: true,
    files: {
      [PREVIEWS]:
        '{\n  "u8g2gl_widget_previews": 1,\n  "widgets": {\n    "wd_train_formation": [\n      { "name": "short train", "width": 128, "height": 32, "props": { "font": "u8g2_font_6x10_mr", "max_carriages": 4 } }\n    ]\n  }\n}\n',
    },
  });
  await openShell(page, session.url);
  await projectRenderer(page);
  await page.click(`.sidebar .file[data-path="${FORMATION}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_train_formation');
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'short train · 128×32' });
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display)).toEqual({ width: 128, height: 32 });
  const empty = await lit(page);

  // --- Nothing selected: the panel's rows editor for the widget's own <data> ---
  const rows = page.locator('.property-panel [data-section="frame-rows"]');
  await expect(rows.locator('[data-collection="."]')).toBeVisible();
  const grid = rows.getByRole('table', { name: 'wd_train_formation rows in this frame' });
  await rows.getByRole('button', { name: '+ Row' }).click();
  await rows.getByRole('button', { name: '+ Row' }).click();
  await expect(grid.locator('tbody tr')).toHaveCount(2);
  // Drawn at once, through the same fill path as a sample set's rows.
  await expect.poll(() => lit(page)).toBeGreaterThan(empty);
  const drawn = await lit(page);
  // Capacity is the frame's: max_carriages 4.
  await rows.getByRole('button', { name: '+ Row' }).click();
  await rows.getByRole('button', { name: '+ Row' }).click();
  await expect(rows.getByRole('button', { name: '+ Row' })).toBeDisabled();
  await expect.poll(() => lit(page)).toBeGreaterThan(drawn);

  // --- Not written until Update; Update writes the rows into the frame ---
  expect(JSON.parse(read(PREVIEWS)).widgets.wd_train_formation[0].rows).toBeUndefined();
  await page.locator('.property-panel').getByRole('button', { name: 'Update frame' }).click();
  await expect
    .poll(() => (JSON.parse(read(PREVIEWS)) as { widgets: Record<string, { rows?: Record<string, unknown[]> }[]> }).widgets.wd_train_formation?.[0]?.rows?.['.']?.length)
    .toBe(4);
  await expect(page.locator('.property-panel').getByRole('button', { name: 'Update frame' })).toHaveCount(0);
  // Saved, the frame draws them from the file, as before.
  await expect.poll(() => lit(page)).toBeGreaterThan(drawn);
});

test('a usage frame draws the active sample set’s rows for its instance, as its screen does', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({
    toolchain: true,
    files: {
      'samples/typical.json': JSON.stringify(
        {
          u8g2gl_samples: 1,
          values: {},
          rows: { 'screens/screen_departures.xml': { services: [{ cells: ['19:55', 'Reading', '4', 'On time'] }] } },
        },
        null,
        2,
      ),
    },
  });
  await openShell(page, session.url);
  await projectRenderer(page);
  await page.click(`.sidebar .file[data-path="${LIST}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_service_list');
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'departures › services · 190×13' });
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display)).toEqual({ width: 190, height: 13 });
  // The usage's screen opens on typical, its first own set (ui_spec §11.4),
  // so the rows are drawn; with no sample set chosen for that screen, none are.
  await expect.poll(() => lit(page)).toBeGreaterThan(0);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(undefined));
  await expect.poll(() => lit(page)).toBe(0);

  // The set chosen: the usage draws its rows, with the screen's columns.
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose('typical'));
  await expect.poll(() => lit(page)).toBeGreaterThan(0);
  // The panel edits them in the set, as the Sample data view does.
  const rows = page.locator('.property-panel [data-section="frame-rows"]');
  await expect(rows).toContainText("This usage's rows are the sample set 'typical''s for services");
  await rows.getByRole('button', { name: 'Remove row 1' }).click();
  await expect.poll(() => lit(page)).toBe(0);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.textOf('samples/typical.json') ?? ''))
    .toContain('"services": []');
});

// editFast
// Two cells, a row and two prop values of the frame shown, edited with no
// redraw of the panel between them.
async function editFast(page: Page): Promise<void> {
  const rows = page.locator('.property-panel [data-section="frame-rows"]');
  const values = page.locator('.property-panel [data-section="free-values"]');
  const edits: readonly (readonly [Locator, string])[] = [
    [rows.getByRole('textbox', { name: 'cells[0] of row 1', exact: true }), 'Orchids'],
    [rows.getByRole('textbox', { name: 'cells[1] of row 1', exact: true }), '19.5C'],
    [values.locator('.field[data-field="max_rows"] input'), '5'],
    [values.locator('.field[data-field="max_cell_chars"] input'), '12'],
  ];
  for (const [input, text] of edits) {
    await input.fill(text);
    await input.press('Enter');
  }
  await rows.getByRole('button', { name: '+ Row' }).click();
}

test('a free frame keeps every row and value edited before the panel redraws', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${LIST}"]`);
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'Free frame' });
  const rows = page.locator('.property-panel [data-section="frame-rows"]');
  await rows.getByRole('button', { name: '+ Row' }).click();
  await expect(rows.locator('tbody tr')).toHaveCount(1);

  const release = await holdFrames(page);
  await editFast(page);
  await release();

  await expect
    .poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.widgetFrames.freeOf('wd_service_list')))
    .toMatchObject({ values: { max_rows: '5', max_cell_chars: '12' }, rows: { '.': [{ cells: ['Orchids', '19.5C'] }, { cells: [] }] } });
  await expect(rows.locator('tbody tr')).toHaveCount(2);
});

test('Update writes every row and value edited on a saved frame before the panel redraws', async ({ page }) => {
  const frame = { name: 'board', width: 190, height: 26, props: { font: 'u8g2_font_6x10_mr' }, rows: { '.': [{ cells: ['10:15'] }] } };
  session = await startDesign({ files: { [PREVIEWS]: JSON.stringify({ u8g2gl_widget_previews: 1, widgets: { wd_service_list: [frame] } }) } });
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${LIST}"]`);
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'board · 190×26' });
  const cell = page.locator('.property-panel [data-section="frame-rows"]').getByRole('textbox', { name: 'cells[1] of row 1', exact: true });
  // One edit first, so Update is there to press.
  await cell.fill('Reading');
  await cell.press('Enter');
  const update = page.locator('.property-panel').getByRole('button', { name: 'Update frame' });
  await expect(update).toBeVisible();

  const release = await holdFrames(page);
  await editFast(page);
  await update.click();
  await release();

  await expect
    .poll(() => JSON.parse(read(PREVIEWS)).widgets.wd_service_list[0])
    .toMatchObject({ props: { max_rows: 5, max_cell_chars: 12 }, rows: { '.': [{ cells: ['Orchids', '19.5C'] }, { cells: [] }] } });
  await expect(update).toHaveCount(0);
});
