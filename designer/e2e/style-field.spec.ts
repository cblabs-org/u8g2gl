/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/style-field.spec.ts
 * Purpose: A declared style is applied without XML (§10, ui_spec §9.1): the
 *          selected label's Style field offers the project's styles; choosing
 *          one writes `style=` and the canvas draws the style; the label's own
 *          `font`, which the style also sets, can then be Reset with no
 *          problem and the same drawing, the field showing the font as the
 *          style's; choosing *not set* removes `style=`; and each of the three
 *          is one undo stop.
 * Description: Against the real `u8g2gl design` on a fresh copy of the
 *              departures project, given a style `plat` that sets the font
 *              `plat_label` already writes and a border, so applying it is seen
 *              on the canvas (the border) and resetting the label's own font
 *              changes nothing drawn (the style supplies the same font).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, canvasPixels, clickCanvas, litIn, nextFrames, openFile, openShell, placeCaret } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const SCREEN = 'screens/screen_departures.xml';
const FONT = 'u8g2_font_helvR08_tr';
const GLOBALS = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
  '</globals>',
  `    <styles>\n        <style name="plat" font="${FONT}" border="true" />\n        <style name="boxed" border="true" />\n    </styles>\n</globals>`,
);
const SCREEN_TEXT = readFileSync(join(PROJECT_FIXTURE, ...SCREEN.split('/')), 'utf8');
/** plat_label's line as the fixture writes it. */
const PLAT_LABEL = `<u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" font="${FONT}" text="Plat" align="center" />`;
/** plat_label's box on the device. */
const PLAT_BOX = { x: 5, y: 6, width: 18, height: 13 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
/** A field of the panel by attribute. */
const field = (page: Page, key: string) => panel(page).locator(`[data-field="${key}"]`);

/** plat_label's line in the screen's buffer. */
async function platLine(page: Page): Promise<string> {
  return (await bufferText(page, SCREEN)).split('\n').find((line) => line.includes('name="plat_label"'))?.trim() ?? '';
}

/** The Problems rows' messages in the screen. */
async function screenProblems(page: Page): Promise<string[]> {
  return page.evaluate(
    (screen) =>
      (window as unknown as TestHandle).__u8g2gl.problems
        .get()
        .filter((row) => row.file === screen)
        .map((row) => row.message),
    SCREEN,
  );
}

/** Undo once, with the editor's own key, as a user would. */
async function undo(page: Page): Promise<void> {
  await page.locator(`.editor-host[data-editor-path="${SCREEN}"] .view-lines`).click();
  const mac = await page.evaluate(() => /Macintosh/.test(navigator.userAgent));
  await page.keyboard.press(mac ? 'Meta+z' : 'Control+z');
}

/** The frame once it has settled: two equal reads a few frames apart. */
async function settledFrame(page: Page): Promise<string> {
  let previous = '';
  for (;;) {
    await nextFrames(page, 3);
    const current = await canvasPixels(page);
    if (current === previous) return current;
    previous = current;
  }
}

test('a label’s Style field applies a declared style, its font then comes from the style, and none removes it; each one undo stop', async ({ page }) => {
  // --- A fresh load: the departures screen with a still frame, plat_label selected ---
  session = await startDesign({ files: { 'globals.xml': GLOBALS } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await clickCanvas(page, 12, 12);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_label');
  expect(await platLine(page)).toBe(PLAT_LABEL);
  const unstyledLit = await litIn(page, PLAT_BOX);

  // --- The Style field: first in the label's own section, the declared styles its choices ---
  const style = field(page, 'style').getByRole('combobox', { name: 'style', exact: true });
  await expect(panel(page).locator('[data-section="element"] .field').first()).toHaveAttribute('data-field', 'style');
  await expect(style.locator('option')).toHaveText(['not set', 'plat', 'boxed']);
  await expect(style).toHaveValue('');

  // --- Choose plat: style= written, the canvas draws the style (its border) ---
  await style.selectOption('plat');
  await expect.poll(() => platLine(page)).toBe(PLAT_LABEL.replace(' align="center" />', ' align="center" style="plat" />'));
  await expect.poll(() => litIn(page, PLAT_BOX)).toBeGreaterThan(unstyledLit);
  await expect.poll(() => screenProblems(page)).toEqual([]);
  const styled = await settledFrame(page);
  // The font is the label's own, and the style supplies it too.
  await expect(field(page, 'font').locator('.required')).toHaveAttribute('data-supplied', 'true');

  // --- Reset the label's own font: no problem, the same drawing, the font shown as the style's ---
  await field(page, 'font').getByRole('button', { name: 'Reset font' }).click();
  await expect.poll(() => platLine(page)).toBe('<u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" text="Plat" align="center" style="plat" />');
  await expect.poll(() => screenProblems(page)).toEqual([]);
  await expect(panel(page).locator('.panel-header .field-problem')).toHaveCount(0);
  await expect.poll(() => settledFrame(page)).toBe(styled);
  await expect(field(page, 'font').getByRole('combobox', { name: 'font' }).locator('option:checked')).toHaveText(`from style plat (${FONT})`);
  await expect(field(page, 'font').locator('.from-style')).toContainText(`From style plat: ${FONT}`);

  // --- Choose not set: style= removed; the label then has no font, which validate reports ---
  await style.selectOption('');
  await expect.poll(() => platLine(page)).toBe('<u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" text="Plat" align="center" />');
  await expect.poll(() => screenProblems(page)).toEqual(["Missing required attribute 'font' on <u8g2gl_label>."]);
  await expect(field(page, 'font').locator('.required')).toHaveAttribute('data-supplied', 'false');

  // --- Undo each step: one undo stop apiece, back to the fixture ---
  await undo(page);
  await expect.poll(() => platLine(page)).toBe('<u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" text="Plat" align="center" style="plat" />');
  await expect.poll(() => screenProblems(page)).toEqual([]);
  await undo(page);
  await expect.poll(() => platLine(page)).toBe(PLAT_LABEL.replace(' align="center" />', ' align="center" style="plat" />'));
  await undo(page);
  await expect.poll(() => platLine(page)).toBe(PLAT_LABEL);
  expect(await bufferText(page, SCREEN)).toBe(SCREEN_TEXT);
  await expect.poll(() => litIn(page, PLAT_BOX)).toBe(unstyledLit);
});

test('a style no one declares shows as written, flagged, with the validator’s problem on the field', async ({ page }) => {
  session = await startDesign({ files: { 'globals.xml': GLOBALS, [SCREEN]: SCREEN_TEXT.replace(PLAT_LABEL, PLAT_LABEL.replace(' />', ' style="plat2" />')) } });
  // Not openShell: the validator refuses the unknown style, so no fresh frame
  // is drawn to wait for. The element is selected through the XML instead.
  await page.goto(session.url);
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await openFile(page, SCREEN);
  await placeCaret(page, SCREEN, 'name="plat_label"');
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_label');
  const style = field(page, 'style').getByRole('combobox', { name: 'style', exact: true });
  await expect(style).toHaveValue('plat2');
  await expect(style.locator('option:checked')).toHaveText('plat2 (not declared)');
  await expect(field(page, 'style').locator('.field-problem')).toHaveText("Unknown style 'plat2' referenced on <u8g2gl_label>.");
  // Choosing a declared one replaces it.
  await style.selectOption('plat');
  await expect.poll(() => platLine(page)).toBe(PLAT_LABEL.replace(' />', ' style="plat" />'));
  await expect(field(page, 'style').locator('.field-problem')).toHaveCount(0);
});

test('a drawing element has no Style field, and a project widget has one', async ({ page }) => {
  session = await startDesign({ files: { 'globals.xml': GLOBALS } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  // row0, a wd_service_list: 32, 0, 224 × 16.
  await clickCanvas(page, 100, 8);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('row0');
  await expect(panel(page).locator('[data-section="element"] .field').first()).toHaveAttribute('data-field', 'style');
  // header_sep, a u8g2gl_line: a drawing element, which has no object to style (§13.5).
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.selection.select(path, ['header_sep'], 'canvas'), SCREEN);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('header_sep');
  await expect(field(page, 'style')).toHaveCount(0);
});
