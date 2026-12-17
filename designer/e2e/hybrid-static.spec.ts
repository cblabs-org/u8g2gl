/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/hybrid-static.spec.ts
 * Purpose: Static children on a layout + C++ widget in the designer (design_spec
 *          §6.5, ui_spec §6): the property panel lists a layout + C++
 *          widget's `<column>`s as it lists a C++-only widget's, each edit
 *          (an argument, a move, a removal, an addition) is one undo stop,
 *          and the canvas follows every one, because the widget's class lays
 *          its view out from the columns it is handed.
 * Description: The generator's hybrid-static fixture: `wd_columns`, whose class
 *              puts its three labels ("AB", "CD", "EF") side by side, one per
 *              column, each with its column's alignment, and hides a label
 *              with no column. `pair` writes a 40 px right-aligned column and
 *              a 40 px left-aligned one, so "AB" ends at x 40, "CD" starts
 *              there, and "EF" is hidden. With Layout only the class is not
 *              run, so its view is drawn as written: the three labels
 *              left-aligned from 0, 40 and 80. Running the class needs the
 *              project's editor Wasm, so the Emscripten the CLI selects, and
 *              the test skips without it. It starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAYOUT_ONLY_KEY } from '../src/canvas/layout-only';
import { HYBRID_STATIC_FIXTURE, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, litIn, openFile, openShell, selectedNames } from './support/shell';

const SCREEN = 'screens/screen_home.xml';
/** The home screen as the fixture has it. */
const PROJECT_TEXT = readFileSync(join(HYBRID_STATIC_FIXTURE, SCREEN), 'utf8');

/** `pair`'s row, split where its labels fall as written. */
const PAIR_LEFT = { x: 0, y: 20, width: 24, height: 12 };   // "AB" left-aligned would be here
const PAIR_AB = { x: 28, y: 20, width: 12, height: 12 };    // "AB" right-aligned in 0–40
const PAIR_CD = { x: 40, y: 20, width: 12, height: 12 };    // "CD" left-aligned from 40
const PAIR_EF = { x: 80, y: 20, width: 12, height: 12 };    // a third column's "EF", left-aligned from 80
const PAIR_RIGHT = { x: 52, y: 20, width: 68, height: 12 }; // right of "CD": nothing as written

/** `pair`'s column lines, as the fixture writes them. */
const PAIR_COLUMNS = ['            <column width="40" align="right" />', '            <column width="40" align="left" />'];

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// projectRenderer
// Waits until the project's editor Wasm is current, so its classes run.
async function projectRenderer(page: Page): Promise<void> {
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
}

/** Undo once, with the editor's own key, as a user would. */
async function undo(page: Page): Promise<void> {
  await page.locator(`.editor-host[data-editor-path="${SCREEN}"] .view-lines`).click();
  const mac = await page.evaluate(() => /Macintosh/.test(navigator.userAgent));
  await page.keyboard.press(mac ? 'Meta+z' : 'Control+z');
}

/** The panel's column table. */
const table = (page: Page) => page.getByRole('complementary', { name: 'Properties' }).locator('[data-static-tag="column"]');

/** `pair`'s column lines in the buffer, in order. */
async function pairColumns(page: Page): Promise<string[]> {
  const text = await bufferText(page, SCREEN);
  const block = /<wd_columns name="pair"[^>]*>\n([\s\S]*?)\n\s*<\/wd_columns>/.exec(text)?.[1] ?? '';
  return block.split('\n');
}

/** Selects `pair` on the canvas, as a user would, and waits for its table. */
async function selectPair(page: Page): Promise<void> {
  await clickCanvas(page, 30, 26);
  expect((await selectedNames(page)).names).toEqual(['pair']);
  await expect(table(page).locator('tbody tr')).toHaveCount(2);
}

/** The canvas as written: "AB" right-aligned in 0–40, "CD" from 40, "EF" hidden. */
async function asWritten(page: Page): Promise<void> {
  await expect.poll(() => bufferText(page, SCREEN)).toBe(PROJECT_TEXT);
  await expect.poll(() => litIn(page, PAIR_LEFT)).toBe(0);
  await expect.poll(() => litIn(page, PAIR_AB)).toBeGreaterThan(0);
  await expect.poll(() => litIn(page, PAIR_CD)).toBeGreaterThan(0);
  await expect.poll(() => litIn(page, PAIR_RIGHT)).toBe(0);
}

test('a layout + C++ widget’s columns are edited in the panel, each one undo stop, and the canvas follows its class', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: HYBRID_STATIC_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  await asWritten(page);
  await selectPair(page);
  const rows = table(page).locator('tbody tr');
  await expect(rows.nth(0).locator('[data-arg="width"]').getByRole('textbox', { name: 'width' })).toHaveValue('40');
  await expect(rows.nth(0).locator('[data-arg="align"]').getByRole('button', { name: 'right' })).toHaveAttribute('aria-pressed', 'true');

  // --- An argument: the first column left-aligned moves "AB" to the left edge ---
  await rows.nth(0).locator('[data-arg="align"]').getByRole('button', { name: 'left' }).click();
  await expect.poll(() => pairColumns(page)).toEqual(['            <column width="40" align="left" />', PAIR_COLUMNS[1]]);
  await expect.poll(() => litIn(page, PAIR_LEFT)).toBeGreaterThan(0);
  await expect.poll(() => litIn(page, PAIR_AB)).toBe(0);
  await undo(page);
  await asWritten(page);
  // Undo clicks into the editor, whose caret then selects what it is in: select `pair` again.
  await selectPair(page);

  // --- A move: the columns swap, so "AB" is left-aligned from 0 and "CD" right-aligned in 40–80 ---
  await table(page).getByRole('button', { name: 'Move column 1 down' }).click();
  await expect.poll(() => pairColumns(page)).toEqual([PAIR_COLUMNS[1], PAIR_COLUMNS[0]]);
  await expect.poll(() => litIn(page, PAIR_LEFT)).toBeGreaterThan(0);
  await expect.poll(() => litIn(page, PAIR_CD)).toBe(0);
  await expect.poll(() => litIn(page, { x: 68, y: 20, width: 12, height: 12 })).toBeGreaterThan(0);
  await undo(page);
  await asWritten(page);
  await selectPair(page);

  // --- A removal: one column left, so "CD" has none and is hidden ---
  await table(page).getByRole('button', { name: 'Remove column 2' }).click();
  await expect.poll(() => pairColumns(page)).toEqual([PAIR_COLUMNS[0]]);
  await expect.poll(() => litIn(page, PAIR_CD)).toBe(0);
  await expect.poll(() => litIn(page, PAIR_AB)).toBeGreaterThan(0);
  await undo(page);
  await asWritten(page);
  await selectPair(page);

  // --- An addition: a copy of the last, so "EF" gets a column and is shown from 80 ---
  await table(page).getByRole('button', { name: 'Add <column>' }).click();
  await expect.poll(() => pairColumns(page)).toEqual([...PAIR_COLUMNS, PAIR_COLUMNS[1]]);
  await expect(table(page).locator('tbody tr')).toHaveCount(3);
  await expect.poll(() => litIn(page, PAIR_EF)).toBeGreaterThan(0);
  await undo(page);
  await asWritten(page);
});

// pairFrame
// What the canvas shows of `pair`, read in one go so a single poll waits for
// the whole frame: whether it is stale, and which of its cells are lit.
async function pairFrame(page: Page): Promise<{ stale: string | null; left: boolean; ab: boolean; ef: boolean }> {
  return {
    stale: await page.locator('.canvas-frame').getAttribute('data-stale'),
    left: (await litIn(page, PAIR_LEFT)) > 0,
    ab: (await litIn(page, PAIR_AB)) > 0,
    ef: (await litIn(page, PAIR_EF)) > 0,
  };
}

test('Layout only on a fresh load draws a layout + C++ widget’s plain view though it has static children, and off runs its class again', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: HYBRID_STATIC_FIXTURE, toolchain: true });
  // Layout only as this browser remembers it, so the very first frame is drawn with it on.
  await page.addInitScript((key) => localStorage.setItem(key, 'on'), LAYOUT_ONLY_KEY);
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const toggle = page.locator('.layout-only-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // --- On: the view as written, "AB" from the left edge and "EF" shown, not a stale canvas ---
  const plain = { stale: 'false', left: true, ab: false, ef: true };
  await expect.poll(() => pairFrame(page)).toEqual(plain);

  // --- Off: the class's frame, "AB" right-aligned in 0–40 and "EF" hidden ---
  await toggle.click();
  await expect.poll(() => pairFrame(page)).toEqual({ stale: 'false', left: false, ab: true, ef: false });

  // --- On again: the plain view once more ---
  await toggle.click();
  await expect.poll(() => pairFrame(page)).toEqual(plain);
});
