/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/series.spec.ts
 * Purpose: A series end to end with no XML typed (design_spec §8.1): declared
 *          from the binding of a widget that takes one, which makes a schema
 *          1.1 project a 1.2 one; given sample readings as a wave and by hand;
 *          and drawn on the canvas by the widget's own class.
 * Description: Against the real `u8g2gl design` on a copy of the CLI's
 *              `series-project` fixture, whose `wd_trace` draws a dot for each
 *              reading, with its series, its bindings and its schema number
 *              taken out. Running the class needs the project's editor Wasm, so
 *              the first test needs the Emscripten the CLI selects, and skips
 *              without it.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { viewButton } from './support/side-bar';
import { clickCanvas, litIn, openFile, openShell } from './support/shell';

const FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'series-project');
const SCREEN = 'screens/screen_home.xml';
/** Where `line` draws. */
const LINE = { x: 0, y: 0, width: 64, height: 32 } as const;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// textOf
// A document's text now, as the session holds it.
function textOf(page: Page, path: string): Promise<string> {
  return page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.textOf(path) ?? '', path);
}

test('a series is declared from a binding, filled with a wave and drawn by the widget, with no XML typed', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  const original = readFileSync(join(FIXTURE, SCREEN), 'utf8');
  session = await startDesign({
    fixture: FIXTURE,
    toolchain: true,
    files: {
      'globals.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n',
      [SCREEN]: original.replace(/ +<wd_(?!trace name="line").*\n/g, '').replace(' bind_readings="outside"', ''),
    },
  });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await openFile(page, SCREEN);

  // --- Declared from the binding: its RAM shown, both files written ---
  await clickCanvas(page, 30, 16);
  const field = page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="bind_readings"]');
  await field.getByRole('button', { name: /Declare a subject/ }).click();
  await field.getByRole('textbox', { name: 'Subject name' }).fill('outside');
  await field.getByRole('textbox', { name: 'Length' }).fill('48');
  await expect(field.locator('.declare-subject-cost')).toHaveText('96 bytes of RAM: 48 readings of 2 bytes');
  await field.getByRole('button', { name: 'Declare', exact: true }).click();
  await expect.poll(() => textOf(page, 'globals.xml')).toContain('<series name="outside" type="int16" length="48" />');
  await expect.poll(() => textOf(page, SCREEN)).toContain('bind_readings="outside"');

  // --- Saved, which builds the canvas again with room for the new binding, as for any subject ---
  const built = await page.locator('.status-item.wasm').textContent();
  await page.getByRole('button', { name: /unsaved · Save/ }).click();
  await expect(page.locator('.status-item.wasm')).not.toHaveText(built ?? '', { timeout: 400_000 });
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');

  // --- With no set it has no readings, as on the device ---
  await expect.poll(() => litIn(page, LINE)).toBe(0);

  // --- The conventional sets: typical has a wave already ---
  await viewButton(page, 'Data').click();
  const view = page.getByRole('complementary', { name: 'Data', exact: true });
  await view.getByRole('button', { name: 'Create the conventional sets' }).click();
  // One dot for each of 48 readings, each in a column of its own.
  await expect.poll(() => litIn(page, LINE)).toBe(48);

  // --- Filled by hand and by a shape ---
  const cell = view.locator('.sample-value[data-set="typical"][data-subject="outside"]');
  const readings = cell.getByRole('textbox', { name: 'outside in typical' });
  await readings.fill('10\n20\ngap\n30');
  await readings.press('Enter');
  await expect.poll(() => textOf(page, 'samples/typical.json')).toContain('"outside": [10, 20, null, 30]');
  await expect.poll(() => litIn(page, LINE)).toBe(3);
  await cell.getByText('Fill…').click();
  await cell.getByRole('spinbutton', { name: 'Highest reading of outside in typical' }).fill('310');
  await cell.getByRole('button', { name: 'Ramp' }).click();
  await expect(cell.locator('.sample-count')).toHaveText('48 / 48 readings');
  await expect.poll(() => litIn(page, LINE)).toBe(48);
});

test('the subjects table adds a series, raises the schema number, and changes its type and length with its RAM beside it', async ({ page }) => {
  session = await startDesign({
    fixture: FIXTURE,
    files: {
      'u8g2gl.xml': readFileSync(join(FIXTURE, 'u8g2gl.xml'), 'utf8').replace('schema="1.2"', 'schema="1.1"'),
      'globals.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n',
    },
  });
  await page.goto(session.url);
  await openFile(page, 'globals.xml');
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await form.getByRole('button', { name: '+ Series' }).click();
  await expect.poll(() => textOf(page, 'globals.xml')).toContain('type="int16" length="64" />');
  await expect.poll(() => textOf(page, 'u8g2gl.xml')).toContain('schema="1.2"');

  const row = form.locator('table.subjects-table tbody tr');
  await expect(row.locator('.subject-type')).toHaveText('series');
  await expect(row.locator('.subject-cost')).toHaveText('128 bytes of RAM: 64 readings of 2 bytes');
  await row.getByRole('combobox', { name: 'type' }).selectOption('uint8');
  await row.locator('[data-column="max_len"] input').fill('100');
  await row.locator('[data-column="max_len"] input').press('Enter');
  await expect.poll(() => textOf(page, 'globals.xml')).toContain('type="uint8" length="100" />');
  await expect(row.locator('.subject-cost')).toHaveText('100 bytes of RAM: 100 readings of 1 byte');
});
