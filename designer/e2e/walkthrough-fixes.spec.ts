/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/walkthrough-fixes.spec.ts
 * Purpose: What a newcomer's walk through the tutorials tripped on (U-2), one
 *          test per item, so none of it comes back: a suggested name typing
 *          appended to, a click beside the display that did nothing, a
 *          dropdown nothing named, a button below the fold, names cut to
 *          "but…", an align that ignored the style, compile errors that
 *          showed the author's home folder, and a panel left scrolled
 *          sideways.
 * Description: Every test runs at the suite's 1400×820 with the default panes,
 *              which is where the walk saw them, on the projects the tutorials
 *              build (`test/scenarios/`). The compile errors need the
 *              toolchain (u8g2gl toolchain status) and skip without it.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { REPO, startDesign, toolchainAvailable, type DesignSession, type StartOptions } from './support/design-session';
import { bufferText, clickCanvas, devicePoint, openShell, selectedNames } from './support/shell';

/** Tutorial 3's finished project: styles, buttons in a ring, three subjects, two sample sets. */
const SETTINGS = join(REPO, 'test', 'scenarios', 'settings', 'project');
/** Tutorial 4's: a layout + C++ widget placed with two `<column>` children. */
const HYBRID = join(REPO, 'test', 'scenarios', 'hybrid', 'project');
const MAIN = 'screens/screen_main.xml';
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const WIDGET_HEADER = 'widgets/wd_zone_list/wd_zone_list.hpp';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The property panel. */
const panel = (page: Page): Locator => page.getByRole('complementary', { name: 'Properties' });

/** Opens the designer on a project, its `main` screen shown. */
async function openMain(page: Page, options: StartOptions = { fixture: SETTINGS }): Promise<void> {
  session = await startDesign(options);
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${MAIN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
}

/** Selects an element of `main` by its row in the Explorer. */
async function selectRow(page: Page, name: string): Promise<void> {
  await page.locator(`[role="treeitem"][data-name="${name}"] > .element-row`).click();
  await expect(panel(page).locator('.panel-subtitle')).toHaveText(name);
}

/** Opens globals.xml's form. */
async function openGlobals(page: Page): Promise<Locator> {
  await page.click('.sidebar .file[data-path="globals.xml"]');
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await expect(form).toBeVisible();
  return form;
}

/** The text a field has selected. */
async function selectedText(input: Locator): Promise<string> {
  return input.evaluate((element: HTMLInputElement) => element.value.slice(element.selectionStart ?? 0, element.selectionEnd ?? 0));
}

/** How far a box's content is wider than the box, in pixels. */
async function sidewaysOverflow(box: Locator): Promise<number> {
  return box.evaluate((element) => element.scrollWidth - element.clientWidth);
}

/** Whether an element lies wholly inside the visible part of another. */
async function isInside(inner: Locator, outer: Locator): Promise<boolean> {
  const [a, b] = [await inner.boundingBox(), await outer.boundingBox()];
  if (a === null || b === null) return false;
  return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
}

// --- 3: suggested names ---

test('a form that opens on a suggested name has it selected, so typing replaces it', async ({ page }) => {
  await openMain(page);
  // Declare a subject…, from a binding.
  await selectRow(page, 'label_1');
  await panel(page).getByRole('combobox', { name: 'bind_text', exact: true }).selectOption({ label: 'Declare a subject…' });
  const subject = panel(page).getByLabel('Subject name');
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue('label_1_text');
  await page.keyboard.type('greeting');
  await expect(subject).toHaveValue('greeting');

  // Rename…, from globals.xml.
  const form = await openGlobals(page);
  await form.locator('tr[data-subject="brightness"]').getByRole('button', { name: 'Rename Int subject brightness' }).click();
  const renamed = page.getByRole('dialog', { name: 'Rename subject brightness' }).getByRole('textbox', { name: 'New name' });
  await expect(renamed).toHaveValue('brightness');
  await page.keyboard.type('level');
  await expect(renamed).toHaveValue('level');
});

test('@cross-browser a name field is selected when it is clicked into; a second click places the caret', async ({ page }) => {
  await openMain(page);
  const form = await openGlobals(page);
  const name = form.locator('.form-item[data-element="const-int"]').getByRole('textbox', { name: 'name', exact: true });
  await expect(name).toHaveValue('margin');
  await name.click();
  await expect.poll(() => selectedText(name)).toBe('margin');
  await name.click({ position: { x: 14, y: 8 } });
  await expect.poll(() => selectedText(name)).toBe('');
  await page.keyboard.type('X');
  await expect(name).toHaveValue(/^m.*X.*n$/);
  await page.keyboard.press('Escape');

  // Tab into it selects it too.
  await form.locator('.form-item[data-element="const-int"]').getByRole('button', { name: 'About name' }).focus();
  await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await expect.poll(() => selectedText(name)).toBe('margin');

  // A callback's name.
  await page.click(`.sidebar .file[data-path="${MAIN}"]`);
  await selectRow(page, 'button_2');
  const callback = panel(page).getByRole('textbox', { name: 'Event 1 callback' });
  await callback.click();
  await expect.poll(() => selectedText(callback)).toBe('on_units_pressed');
});

// --- 4: clicks round the display ---

/** A point of the stage's dark area, clear of the display and its frame. */
async function darkPoint(page: Page): Promise<{ x: number; y: number }> {
  const stage = await page.locator('.canvas-stage').boundingBox();
  if (stage === null) throw new Error('no canvas stage');
  return { x: stage.x + 24, y: stage.y + stage.height - 24 };
}

test('@cross-browser a click on the dark area round the display clears the selection and gives the canvas the keyboard', async ({ page }) => {
  await openMain(page);
  await selectRow(page, 'button_1');
  const dark = await darkPoint(page);
  await page.mouse.click(dark.x, dark.y);
  await expect.poll(async () => (await selectedNames(page)).names).toEqual([]);
  await expect(page.locator('.canvas-frame')).toBeFocused();

  // The keyboard is the canvas's: a selection made there, then Esc after a click outside a field.
  await clickCanvas(page, 40, 30);
  await expect.poll(async () => (await selectedNames(page)).names).toEqual(['button_2']);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await selectedNames(page)).names).toEqual([]);
});

test('a drag that starts on the dark area does nothing, nor does a press with Shift or while the input preview runs', async ({ page }) => {
  await openMain(page);
  await selectRow(page, 'button_1');
  const before = await bufferText(page, MAIN);
  const dark = await darkPoint(page);

  // Across the display and back out of it: no marquee, no move, no deselect.
  const inside = await devicePoint(page, 100, 60);
  await page.mouse.move(dark.x, dark.y);
  await page.mouse.down();
  await page.mouse.move(inside.x, inside.y, { steps: 6 });
  await page.mouse.up();
  await page.mouse.move(dark.x, dark.y);
  await page.mouse.down();
  await page.mouse.move(dark.x + 40, dark.y - 10, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.down('Shift');
  await page.mouse.click(dark.x, dark.y);
  await page.keyboard.up('Shift');
  expect((await selectedNames(page)).names).toEqual(['button_1']);
  expect(await bufferText(page, MAIN)).toBe(before);

  // The input preview keeps running, with its focus where it was.
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  const state = page.locator('.input-preview-state');
  await expect(state).toHaveAttribute('data-focused', 'button_1');
  await page.mouse.click(dark.x, dark.y);
  await expect(state).toHaveAttribute('data-focused', 'button_1');
  expect((await selectedNames(page)).names).toEqual(['button_1']);
});

// --- 5: labels ---

test('the new event dropdown and the display search are named by the words beside them', async ({ page }) => {
  await openMain(page);
  await selectRow(page, 'button_1');
  const input = panel(page).locator('[data-section="input"]');
  await expect(input.getByText('New event', { exact: true })).toBeVisible();
  await expect(input.getByRole('combobox', { name: 'New event', exact: true })).toBeVisible();
  expect(await sidewaysOverflow(panel(page))).toBe(0);

  await page.click('.sidebar .file[data-path="u8g2gl.xml"]');
  const picker = page.locator('.display-picker').first();
  await picker.getByRole('button', { name: 'Change display…' }).click();
  await expect(picker.getByText('Search the setup name')).toBeVisible();
  await expect(picker.getByRole('textbox', { name: 'Search the setup name', exact: true })).toBeVisible();
});

// --- 6: choosing a display ---

test('the chosen display, its facts and Use this display are in view without scrolling, and nothing overflows sideways', async ({ page }) => {
  const project = readFileSync(join(SETTINGS, 'u8g2gl.xml'), 'utf8').replace(/ *<display [^>]*>\n/, '');
  session = await startDesign({ fixture: SETTINGS, files: { 'u8g2gl.xml': project } });
  await page.goto(session.url);
  await page.getByRole('button', { name: 'Choose a display…' }).click();
  const scroll = page.locator('.project-form-scroll');
  const picker = scroll.locator('.display-picker').first();
  expect(await sidewaysOverflow(scroll)).toBe(0);
  await picker.locator('.display-search input').fill('ssd1306 128x64');
  await picker.locator(`.display-option[data-setup="${DISPLAY}"]`).click();

  // Once the preview has drawn, which is what pushed the button down.
  await expect(picker.locator('.impact-screen')).toHaveCount(3);
  const chosen = picker.locator('.display-candidate');
  const use = picker.getByRole('button', { name: 'Use this display' });
  for (const shown of [chosen.locator('code').first(), chosen.getByText('1024 B framebuffer'), use]) {
    expect(await isInside(shown, scroll)).toBe(true);
  }
  expect(await sidewaysOverflow(scroll)).toBe(0);
  expect(await sidewaysOverflow(scroll.locator('.project-form'))).toBe(0);

  // Still in view with the results, then the form, scrolled.
  await picker.locator('.display-options').evaluate((list) => list.scrollTo(0, list.scrollHeight));
  await scroll.evaluate((form) => form.scrollBy(0, 200));
  expect(await isInside(use, scroll)).toBe(true);
  await use.click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain(DISPLAY);
});

// --- 7: names ---

test('button_1 to button_3 and auto_brightness are readable in the Explorer, the subjects table and the sample values', async ({ page }) => {
  await openMain(page);
  // --- The Explorer: the name whole, and whole again in the row's title ---
  await page.click('.sidebar .file[data-path="screens/screen_brightness.xml"]');
  for (const name of ['button_1', 'button_2', 'button_3', 'progress_bar_1']) {
    const row = page.locator(`[role="treeitem"][data-name="${name}"] > .element-row`);
    await expect(row).toBeVisible();
    expect(await sidewaysOverflow(row.locator('.element-name')), name).toBe(0);
    await expect(row).toHaveAttribute('title', new RegExp(`^${name} `));
  }

  // --- The subjects table: the name whole, and in view while the other columns scroll ---
  const form = await openGlobals(page);
  const wrap = form.locator('.subjects-table-wrap');
  for (const name of ['units', 'brightness', 'auto_brightness']) {
    const input = form.locator(`tr[data-subject="${name}"]`).getByRole('textbox', { name: 'name', exact: true });
    expect(await sidewaysOverflow(input), name).toBe(0);
    await expect(input).toHaveAttribute('title', name);
    await wrap.evaluate((element) => element.scrollTo(element.scrollWidth, 0));
    expect(await isInside(input, wrap), name).toBe(true);
    await wrap.evaluate((element) => element.scrollTo(0, 0));
  }

  // --- The sample values: likewise ---
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Data', exact: true }).click();
  const values = page.locator('.samples-table-wrap');
  const name = values.locator('tr[data-subject="auto_brightness"] th code');
  await expect(name).toHaveText('auto_brightness');
  await values.evaluate((element) => element.scrollTo(element.scrollWidth, 0));
  expect(await isInside(name, values)).toBe(true);
});

// --- 8: inherited values ---

test('a segmented control and a toggle show the value the style gives, dimmed, and a click still writes', async ({ page }) => {
  const globals = readFileSync(join(SETTINGS, 'globals.xml'), 'utf8').replace('align="center" />', 'align="center" invert="true" />');
  await openMain(page, { fixture: SETTINGS, files: { 'globals.xml': globals } });
  await selectRow(page, 'label_1');
  const align = panel(page).getByRole('group', { name: 'align', exact: true });
  const center = align.getByRole('button', { name: 'center' });
  await expect(center).toHaveAttribute('aria-pressed', 'true');
  await expect(align.getByRole('button', { name: 'left' })).toHaveAttribute('aria-pressed', 'false');
  await expect(align).toHaveAttribute('title', 'From style title');
  const colour = (button: Locator): Promise<string> => button.evaluate((element) => getComputedStyle(element).color);
  const inherited = await colour(center);

  // Clicking the inherited value itself writes it, and it is no longer dimmed.
  await center.click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('style="title" align="center"');
  await expect(panel(page).locator('.field[data-field="align"]')).toHaveAttribute('data-written', 'true');
  await expect.poll(() => colour(center)).not.toBe(inherited);

  // The toggle: the style's true, and a click writes the other value.
  await panel(page).locator('details.inherited > summary').click();
  const invert = panel(page).getByRole('switch', { name: 'invert', exact: true });
  await expect(invert).toHaveAttribute('aria-checked', 'true');
  await invert.click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('invert="false"');
  await expect(invert).toHaveAttribute('aria-checked', 'false');
});

// --- 9: compile errors ---

test('a class missing a method: Problems lists the author’s file first, names the project’s paths relative to it, and a click opens it', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  const header = readFileSync(join(HYBRID, WIDGET_HEADER), 'utf8').replace(/ *bool add_zone\([^\n]*\n/, '');
  await openMain(page, { fixture: HYBRID, toolchain: true, files: { [WIDGET_HEADER]: header } });
  const rows = page.locator('.problem[data-code="U8G2GL_EDITOR_BUILD"]');
  await expect(rows.first()).toBeVisible({ timeout: 400_000 });

  // The home folder's `~` is compile-units.test.ts's: a session here has a
  // home of its own, which the toolchain is not under.
  // The compiler reports the library's and the generated file's errors first.
  await expect(rows.first().locator('.where')).toHaveText(/^widgets\/wd_zone_list\/wd_zone_list\.cpp:\d+:\d+$/);
  const text = (await rows.allInnerTexts()).join('\n');
  expect(text).toContain('invoke.h');
  expect(text).not.toContain(REPO);
  expect(text).not.toMatch(/editor-builds/);

  await rows.first().click();
  const source = page.locator('.editor-host').filter({ hasText: 'wd_zone_list::add_zone' });
  await expect(source).toBeVisible();
});

// --- 10: sideways scroll ---

test('the Properties panel never scrolls sideways: static children fit it, and stay put after an align is set', async ({ page }) => {
  await openMain(page, { fixture: HYBRID });
  await selectRow(page, 'zone_list_1');
  const columns = panel(page).locator('[data-static-tag="column"]');
  expect(await sidewaysOverflow(panel(page))).toBe(0);
  await columns.locator('tbody tr').first().getByRole('button', { name: 'right', exact: true }).click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('<column width="84" align="right" />');
  expect(await panel(page).evaluate((element) => [element.scrollLeft, element.scrollWidth - element.clientWidth])).toEqual([0, 0]);
  // Every control is wide enough to read.
  await expect(columns.locator('tbody tr').first().getByRole('textbox', { name: 'width' })).toHaveValue('84');
  expect(await sidewaysOverflow(columns.locator('tbody tr').first().getByRole('textbox', { name: 'width' }))).toBe(0);
});
