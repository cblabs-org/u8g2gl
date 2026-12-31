/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/fonts-view.spec.ts
 * Purpose: The Fonts view end to end (ui_spec §12): browse the built-ins,
 *          each sample drawn only as its row nears the view, and add one to
 *          the project as one undo stop; the string ruler's width is the
 *          width the canvas draws the same text at; and "Browse
 *          fonts…" from a label's font field, choosing a font the project has
 *          not declared, changes two documents, each undone on its own. What
 *          is chosen, and the button that uses it, stay in sight.
 * Description: Against the real `u8g2gl design` on a copy of the departures
 *              project, with no toolchain: the framework editor Wasm draws
 *              every font by injection. Undo is each Monaco model's own,
 *              through the test handle, as project-form.spec.ts does. The
 *              canvas's width of a label is the lit pixels inside its
 *              rectangle, read back from the frame canvas.
 */

import { expect, test, type Page } from '@playwright/test';
import FONT_NAMES from '@u8g2gl/data/u8g2-fonts.json' with { type: 'json' };
import type { TestHandle } from '../src/test-hooks';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_departures.xml';
/** A built-in font the departures project does not declare. */
const FONT = 'u8g2_font_ncenB08_tr';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// undo
// Undoes the last stop of one file's buffer.
async function undo(page: Page, file: string): Promise<void> {
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), file);
}

// fontsView
// The Fonts view in the sidebar.
const fontsView = (page: Page) => page.getByRole('complementary', { name: 'Fonts' });

// openFontsView
// Opens the view from the side bar.
async function openFontsView(page: Page): Promise<void> {
  await page.locator('.activity-bar').getByRole('button', { name: 'Fonts' }).click();
  await expect(fontsView(page)).toBeVisible();
}

// chooseBuiltin
// Searches the view's built-in list for a font and selects it.
async function chooseBuiltin(page: Page, name: string): Promise<void> {
  await fontsView(page).getByRole('textbox', { name: 'Search fonts' }).fill(name);
  await fontsView(page).locator(`.font-option[data-font="${name}"]`).click();
  await expect(fontsView(page).locator(`.font-detail[data-font="${name}"]`)).toBeVisible();
}

// canvasInk
// The lit pixels' box inside a device rectangle of the frame canvas.
async function canvasInk(page: Page, rect: readonly [number, number, number, number]): Promise<{ width: number; height: number }> {
  return page.evaluate(([rx, ry, rw, rh]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.canvas-frame canvas.frame');
    const context = canvas?.getContext('2d');
    if (canvas == null || context == null) return { width: -1, height: -1 };
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -1;
    let maxY = -1;
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        if ((data[(y * canvas.width + x) * 4] ?? 0) > 128) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    return maxX < 0 ? { width: 0, height: 0 } : { width: maxX - minX + 1, height: maxY - minY + 1 };
  }, rect);
}

test('browse the built-ins, see a font\'s glyphs, Add to project as one undo stop, and undo it', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'globals.xml');
  const before = await bufferText(page, 'globals.xml');
  await openFontsView(page);
  await expect(fontsView(page).locator('.font-project-row')).toHaveCount(2);
  // Every built-in is listed, but a sample is drawn only near the view.
  const options = fontsView(page).locator('.font-option');
  await expect(options).toHaveCount(FONT_NAMES.length);
  const drawn = await fontsView(page).locator('.font-option[data-drawn="true"]').count();
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThan(100);
  await options.nth(FONT_NAMES.length - 1).scrollIntoViewIfNeeded();
  await expect(options.nth(FONT_NAMES.length - 1)).toHaveAttribute('data-drawn', 'true');

  await chooseBuiltin(page, FONT);
  // The grid is drawn by the editor Wasm, one cell per glyph: 95 for a _tr font.
  await expect(fontsView(page).locator('canvas.glyph-grid')).toHaveAttribute('data-cells', '95');
  await expect(fontsView(page).getByRole('button', { name: 'Add to project' })).toBeVisible();
  await fontsView(page).getByRole('button', { name: 'Add to project' }).click();
  await expect.poll(() => bufferText(page, 'globals.xml')).toContain(`<builtin name="${FONT}" />`);
  await expect(fontsView(page).locator('.font-project-row')).toHaveCount(3);
  await expect(fontsView(page).getByRole('button', { name: 'Add to project' })).toHaveCount(0);

  await undo(page, 'globals.xml');
  await expect.poll(() => bufferText(page, 'globals.xml')).toBe(before);
});

test('the ruler\'s width and height are the canvas\'s for the same text in the same font', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFontsView(page);
  // plat_label draws "Plat" in u8g2_font_helvR08_tr inside x 5, y 6, 18 x 13.
  await fontsView(page).locator('.font-project-row[data-font="u8g2_font_helvR08_tr"]').click();
  await fontsView(page).getByRole('textbox', { name: 'Ruler text' }).fill('Plat');
  const reading = fontsView(page).locator('.font-ruler-reading');
  await expect(reading).toHaveText(/^\d+ × \d+ px, as drawn$/);
  // Its rectangle's last rows overlap the train formation's top edge (y 17),
  // so only the rows above it are read: "Plat" has no descender to lose.
  const canvas = await canvasInk(page, [5, 6, 18, 11]);
  expect(canvas.width).toBeGreaterThan(0);
  await expect(reading).toHaveAttribute('data-width', String(canvas.width));
  await expect(reading).toHaveAttribute('data-height', String(canvas.height));
});

test('"Browse fonts…" from a label, choosing an undeclared font, is two edits in two documents, each undone in its own', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'globals.xml');
  await openFile(page, SCREEN);
  const globalsBefore = await bufferText(page, 'globals.xml');
  const screenBefore = await bufferText(page, SCREEN);
  await clickCanvas(page, 12, 12); // plat_label
  const panel = page.getByRole('complementary', { name: 'Properties' });
  await panel.locator('[data-field="font"]').getByRole('button', { name: 'Browse fonts…' }).click();

  // --- The view opens for the field, and says what an undeclared choice costs ---
  await expect(fontsView(page).locator('.fonts-request')).toContainText('plat_label.font');
  await chooseBuiltin(page, FONT);
  await expect(fontsView(page).locator('[data-note="two-edits"]')).toContainText('two edits');
  await fontsView(page).getByRole('button', { name: 'Use for plat_label.font' }).click();

  // --- Two documents changed, and the view went back to the Explorer ---
  await expect.poll(() => bufferText(page, 'globals.xml')).toContain(`<builtin name="${FONT}" />`);
  await expect.poll(() => bufferText(page, SCREEN)).toContain(`name="plat_label" x="5" y="6" width="18" height="13" font="${FONT}"`);
  await expect(fontsView(page)).toHaveCount(0);

  // --- One undo in each document restores it ---
  await undo(page, SCREEN);
  await expect.poll(() => bufferText(page, SCREEN)).toBe(screenBefore);
  expect(await bufferText(page, 'globals.xml')).not.toBe(globalsBefore);
  await undo(page, 'globals.xml');
  await expect.poll(() => bufferText(page, 'globals.xml')).toBe(globalsBefore);
});

/** Opens the view for plat_label's font, selecting the label first. */
async function browseForLabel(page: Page): Promise<void> {
  await openFile(page, SCREEN);
  await clickCanvas(page, 12, 12); // plat_label
  await browseAgain(page);
}

/** Opens the view for plat_label's font, the label still selected. */
async function browseAgain(page: Page): Promise<void> {
  await page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="font"]').getByRole('button', { name: 'Browse fonts…' }).click();
  await expect(fontsView(page).locator('.fonts-request')).toContainText('plat_label.font');
}

/** plat_label's font, as its document has it. */
const labelFont = async (page: Page): Promise<string | undefined> => /name="plat_label"[^>]* font="([^"]*)"/.exec(await bufferText(page, SCREEN))?.[1];

test('a font chosen far down the list is named beside its button, both in sight, and the search has the keyboard at first @cross-browser', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await browseForLabel(page);
  await expect(fontsView(page).getByRole('textbox', { name: 'Search fonts' })).toBeFocused();

  // --- The glyphs are folded away while the rows are compared, and open on request ---
  await expect(fontsView(page).locator('canvas.glyph-grid')).toHaveCount(0);
  const row = fontsView(page).locator('.font-option').nth(1000);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  const name = await row.getAttribute('data-font');
  await expect(fontsView(page).locator('.font-detail h3')).toHaveText(name!);
  const use = fontsView(page).getByRole('button', { name: 'Use for plat_label.font' });
  await expect(use).toBeInViewport({ ratio: 1 });
  await fontsView(page).getByRole('button', { name: 'Show glyphs' }).click();
  await expect(fontsView(page).locator('canvas.glyph-grid')).toBeInViewport();
  await expect(use).toBeInViewport({ ratio: 1 });

  await use.click();
  await expect.poll(() => labelFont(page)).toBe(name);
  await expect(fontsView(page)).toHaveCount(0);
});

test('Enter or a double click on a font uses it for the field, as one edit in each document @cross-browser', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'globals.xml');
  await browseForLabel(page);
  for (const [name, take] of [
    ['u8g2_font_5x8_tr', 'Enter'],
    ['u8g2_font_6x12_tr', 'double click'],
  ] as const) {
    if (take !== 'Enter') await browseAgain(page);
    await fontsView(page).getByRole('textbox', { name: 'Search fonts' }).fill(name);
    const row = fontsView(page).locator(`.font-option[data-font="${name}"]`);
    if (take === 'Enter') await row.press('Enter');
    else await row.dblclick();
    await expect.poll(() => labelFont(page), take).toBe(name);
    expect((await bufferText(page, 'globals.xml')).split(`<builtin name="${name}" />`), take).toHaveLength(2);
    await expect(fontsView(page), take).toHaveCount(0);
  }
});

test('browsing with no field to choose for, a double click only selects, and Add to project stays in sight', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'globals.xml');
  const before = await bufferText(page, 'globals.xml');
  await openFontsView(page);
  const row = fontsView(page).locator('.font-option').nth(1000);
  await row.scrollIntoViewIfNeeded();
  await row.dblclick();
  await expect(fontsView(page).locator('.font-detail h3')).toHaveText((await row.getAttribute('data-font'))!);
  await expect(fontsView(page).getByRole('button', { name: 'Add to project' })).toBeInViewport({ ratio: 1 });
  await expect(fontsView(page).locator('canvas.glyph-grid')).toBeInViewport();
  expect(await bufferText(page, 'globals.xml')).toBe(before);
});

test('a field that wants a fixed-width font opens the list on those, and Width and Size narrow it to the smallest', async ({ page }) => {
  const screen = 'screens/screen_console.xml';
  session = await startDesign({
    files: { [screen]: '<screen name="console">\n  <view>\n    <u8g2gl_log name="console_log" x="0" y="0" width="256" height="64" font="u8g2_font_6x10_mr" />\n  </view>\n</screen>\n' },
  });
  await openShell(page, session.url);
  await openFile(page, screen);
  await clickCanvas(page, 12, 12);
  await page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="font"]').getByRole('button', { name: 'Browse fonts…' }).click();

  // --- It starts on fixed-width fonts, says why, and can be changed ---
  const view = fontsView(page);
  const width = view.getByRole('combobox', { name: 'Width' });
  await expect(view.locator('.fonts-request')).toContainText('the list starts with fixed-width fonts');
  await expect(width).toHaveValue('fixed');
  await expect(view.locator('.font-option[data-font="u8g2_font_4x6_tf"]')).toHaveCount(1);
  await expect(view.locator('.font-option[data-font="u8g2_font_helvR08_tr"]')).toHaveCount(0);

  // --- A size fills the height range; a range of the author's own is no named size ---
  await view.getByRole('combobox', { name: 'Size' }).selectOption('tiny');
  await expect(view.getByRole('textbox', { name: 'Maximum height' })).toHaveValue('6');
  await expect(view.locator('.font-option[data-font="u8g2_font_4x6_tf"]')).toContainText('6 px high · fixed width, 4 px');
  await expect(view.locator('.font-option[data-font="u8g2_font_5x7_tf"]')).toHaveCount(0);
  await view.getByRole('combobox', { name: 'Order' }).selectOption('smallest');
  await expect(view.locator('.font-option').first()).toContainText('3 px high');
  await view.getByRole('textbox', { name: 'Maximum height' }).fill('9');
  await expect(view.getByRole('combobox', { name: 'Size' })).toHaveValue('other');
  await view.getByRole('combobox', { name: 'Size' }).selectOption('');
  await expect(view.getByRole('textbox', { name: 'Maximum height' })).toHaveValue('');
  await width.selectOption('');
  await expect(view.locator('.font-option')).toHaveCount(FONT_NAMES.length);
});
