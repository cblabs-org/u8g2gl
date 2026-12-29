/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/project-targets.spec.ts
 * Purpose: The u8g2gl.xml editor end to end (ui_spec §6.4, [U-3]): the display
 *          picker changes the canvas's size and undo restores it; its impact
 *          preview marks an element the new display would not hold, before
 *          anything is written; a second target is switched to from the status
 *          bar with the file left clean, and the choice survives a reload; the
 *          target section shows the board-side constructor snippet where the
 *          pin fields were, follows the display, and copies it; a mirror
 *          applies without resizing; the last target cannot be removed.
 * Description: Against the real `u8g2gl design` on a copy of the departures
 *              project, in the end-to-end test build. The canvas's size is
 *              read from its toolbar, which stays in the page while the form
 *              covers it, and from the status bar.
 */

import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, openFile, openShell } from './support/shell';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

const SPI = 'U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI';
const I2C = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

/** The canvas's display size, from its toolbar. */
const canvasSize = (page: Page) => page.locator('.canvas-toolbar .dim');
/** The u8g2gl.xml form. */
const form = (page: Page) => page.locator('.project-form[data-form-file="u8g2gl.xml"]');

// pickDisplay
// Opens the first target's picker, searches, chooses a setup, and waits for its
// impact preview.
async function pickDisplay(page: Page, query: string, setup: string): Promise<void> {
  const picker = form(page).locator('.display-picker').first();
  await picker.getByRole('button', { name: 'Change display…' }).click();
  await picker.getByRole('textbox', { name: 'Search the setup name' }).fill(query);
  await picker.locator(`.display-option[data-setup="${setup}"]`).click();
  await expect(picker.locator('.impact-preview')).toBeVisible({ timeout: 15_000 });
}

test('the display picker changes the canvas size, as one undo stop; the preview first marks what falls outside', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await expect(canvasSize(page)).toHaveText('256×64');
  await openFile(page, 'u8g2gl.xml');
  const before = await bufferText(page, 'u8g2gl.xml');

  await pickDisplay(page, 'ssd1306 128x64 noname hw_i2c', I2C);
  // --- The preview: every screen at 128×64, the elements past x=128 marked ---
  const screen = form(page).locator('.impact-screen[data-screen="departures"]');
  await expect(screen).toBeVisible();
  const outside = (await screen.getAttribute('data-outside')) ?? '';
  expect(outside.split(' ').filter((name) => name !== '').length).toBeGreaterThan(0);
  await expect(screen.locator('.impact-outside').first()).toBeAttached();
  const ms = Number(await form(page).locator('.impact-preview').getAttribute('data-preview-ms'));
  console.log(`impact preview: departures project, 1 screen at ${I2C}: ${ms} ms, outside: ${outside}`);
  // Nothing is written until the author confirms.
  expect(await bufferText(page, 'u8g2gl.xml')).toBe(before);
  await expect(canvasSize(page)).toHaveText('256×64');

  // --- Confirmed: one edit, where the setup is written, and the canvas follows ---
  await form(page).getByRole('button', { name: 'Use this display' }).click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toBe(before.replace(SPI, I2C));
  await expect(canvasSize(page)).toHaveText('128×64');

  // --- Undo restores the text and the canvas ---
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.modelOf('u8g2gl.xml')?.undo());
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toBe(before);
  await expect(canvasSize(page)).toHaveText('256×64');
});

test('a second target is switched to from the status bar: the canvas follows, the file stays clean, and the choice survives a reload', async ({ page }) => {
  const project = `<?xml version="1.0" encoding="UTF-8"?>
<u8g2gl schema="1.0" name="probe" version="1.0.0">
    <targets>
        <target name="primary"><display setup="${SPI}" rotation="R0" /></target>
        <target name="compact">
            <display setup="${I2C}" />
        </target>
    </targets>
    <output dir="generated" />
</u8g2gl>
`;
  session = await startDesign({ files: { 'u8g2gl.xml': project } });
  await openShell(page, session.url);
  const switcher = page.locator('.status-bar').getByRole('combobox', { name: 'Target' });
  await expect(switcher).toHaveValue('primary');
  await expect(canvasSize(page)).toHaveText('256×64');

  await switcher.selectOption('compact');
  await expect(canvasSize(page)).toHaveText('128×64');
  await expect(page.locator('.status-item.target')).toContainText('SSD1306 128×64');
  // Never an edit: nothing unsaved, the disk untouched, no undo step.
  await expect(page.locator('.status-bar .unsaved-save')).toHaveCount(0);
  expect(session.read('u8g2gl.xml')).toBe(project);

  await page.reload();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await expect(page.locator('.status-bar').getByRole('combobox', { name: 'Target' })).toHaveValue('compact');
  await expect(canvasSize(page)).toHaveText('128×64');

  // Renaming the chosen target falls back to the first.
  session.write('u8g2gl.xml', project.replace('name="compact"', 'name="small"'));
  await expect(page.locator('.status-bar').getByRole('combobox', { name: 'Target' })).toHaveValue('primary');
  await expect(canvasSize(page)).toHaveText('256×64');
});

test('targets are added, renamed and reordered in the form; the last one cannot be removed', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'u8g2gl.xml');
  await expect(form(page).getByRole('button', { name: 'Remove Target primary' })).toBeDisabled();

  await form(page).getByRole('button', { name: '+ Target' }).click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain(`<target name="target_1">`);
  expect(await bufferText(page, 'u8g2gl.xml')).toContain(`<display setup="${SPI}" />`);
  await expect(form(page).getByRole('button', { name: 'Remove Target primary' })).toBeEnabled();

  const name = form(page).locator('.form-item[data-node="u8g2gl.xml>targets#1"] .form-field[data-field="target/name"]').getByRole('textbox', { name: 'name' });
  await name.fill('bench');
  await name.press('Enter');
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain('<target name="bench">');

  await form(page).getByRole('button', { name: 'Move Target bench up' }).click();
  await expect.poll(async () => (await bufferText(page, 'u8g2gl.xml')).indexOf('bench') < (await bufferText(page, 'u8g2gl.xml')).indexOf('primary')).toBe(true);
});

test('the target section shows the constructor snippet, which follows the display and copies; no pin field exists', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'u8g2gl.xml');
  const panel = form(page).locator('.constructor-snippet').first();
  const text = panel.getByLabel('Constructor snippet');

  // --- The demo's SSD1322, with a placeholder per pin, and the lead line ---
  await expect(panel).toHaveAttribute('data-snippet-setup', SPI);
  await expect(panel).toContainText("Pins and bus are configured by your firmware's board");
  for (const pin of ['DISPLAY_CS', 'DISPLAY_DC', 'DISPLAY_RESET']) await expect(text).toContainText(`#define ${pin}`);
  await expect(text).toContainText(`${SPI} display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);`);
  // No pin field and no <bus> exist any more.
  for (const id of ['display/cs', 'display/dc', 'display/reset', 'display/address']) await expect(form(page).locator(`.form-field[data-field="${id}"]`)).toHaveCount(0);
  await expect(form(page).locator('[data-element="bus"]')).toHaveCount(0);

  // --- Copy puts exactly the shown text on the clipboard, and says so ---
  await panel.getByRole('button', { name: 'Copy' }).click();
  await expect(panel.getByRole('status')).toHaveText('Copied to the clipboard.');
  const shown = await text.textContent();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown);

  // --- A HW I²C SSD1306 changes it: its own pins and the address line ---
  await pickDisplay(page, 'ssd1306 128x64 noname hw_i2c', I2C);
  await form(page).getByRole('button', { name: 'Use this display' }).click();
  await expect(panel).toHaveAttribute('data-snippet-setup', I2C);
  await expect(text).toContainText('// display.setI2CAddress(0x3C * 2);');
  await expect(text).toContainText('#define DISPLAY_CLOCK');
  await expect(text).not.toContainText('DISPLAY_CS');
  // The project was edited only by the picker, never by the panel.
  expect(await bufferText(page, 'u8g2gl.xml')).not.toContain('DISPLAY_');
});

test('choosing "mirrored left–right" applies at once and leaves the canvas 256×64', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await expect(canvasSize(page)).toHaveText('256×64');
  await openFile(page, 'u8g2gl.xml');
  const rotation = form(page).locator('.form-field[data-field="display/rotation"]');
  await rotation.getByRole('combobox', { name: 'rotation' }).selectOption({ label: 'MIRROR · mirrored left–right' });
  // No impact preview: a mirror keeps the size, as R0↔R2 does.
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain('rotation="MIRROR"');
  await expect(rotation.locator('.rotation-candidate')).toHaveCount(0);
  await expect(canvasSize(page)).toHaveText('256×64');
  await expect(rotation.locator('[data-help="rotation"]')).toContainText('setFlipMode()');
  await expect(form(page).getByLabel('Constructor snippet').first()).toContainText('it is U8G2_MIRROR.');
});

test('the Output section shows what generate would write, from the fields as they are', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, 'u8g2gl.xml');
  const example = form(page).locator('[data-example="output"]');
  await expect(example).toContainText('generated/ui_screen_departures.cpp');
  const dir = form(page).locator('.form-field[data-field="output/dir"]').getByRole('combobox', { name: 'dir' });
  await dir.fill('src/ui');
  await dir.press('Enter');
  await expect(example).toContainText('src/ui/ui_screen_departures.cpp');
  await expect(example).toContainText('ui_screen_departures_init()');
});

test('a project whose display is written on its target is drawn, says what is wrong, and one press fixes it', async ({ page }) => {
  // What `u8g2gl init --display` wrote before 1.0, with a rotation added.
  const line = `<target name="main" setup="${I2C}" rotation="R1" />`;
  const project = `<?xml version="1.0" encoding="UTF-8"?>
<u8g2gl schema="1.0" name="probe" version="1.0.0">
    <targets>
        ${line}
    </targets>
    <output dir="generated" />
</u8g2gl>
`;
  session = await startDesign({ files: { 'u8g2gl.xml': project } });
  await openShell(page, session.url);
  // --- Meanwhile the canvas draws it at the size it means ---
  await expect(canvasSize(page)).toHaveText('64×128');
  await openFile(page, 'u8g2gl.xml');
  const picker = form(page).locator('.display-picker').first();
  await expect(picker.locator('.display-setup')).toHaveText(I2C);
  await expect(form(page)).toContainText(`write <display setup="${I2C}" rotation="R1" /> inside the <target>`);

  // --- One press moves both, as one undo stop ---
  await picker.getByRole('button', { name: 'Move it to <display>' }).click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toMatch(new RegExp(`<target name="main">\\s*<display setup="${I2C}" rotation="R1" />\\s*</target>`));
  await expect(form(page)).not.toContainText('Unknown attribute');
  await expect(canvasSize(page)).toHaveText('64×128');
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.modelOf('u8g2gl.xml')?.undo());
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toBe(project);

  // --- Choosing another display fixes it too, keeping the rotation ---
  await pickDisplay(page, 'ssd1322 256x64 4w_hw_spi', SPI);
  await form(page).getByRole('button', { name: 'Use this display' }).click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toMatch(new RegExp(`<target name="main">\\s*<display setup="${SPI}" rotation="R1" />\\s*</target>`));
  await expect(canvasSize(page)).toHaveText('64×256');
});
