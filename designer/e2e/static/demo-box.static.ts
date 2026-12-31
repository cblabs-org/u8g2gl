/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/demo-box.static.ts
 * Purpose: The demo's box (ui_spec §6, U-5 WO3): Generate and every general
 *          Save open it, because the page cannot write to the author's
 *          computer; its download is the bar's, last edit included; it can be
 *          cancelled and come back to until the changes are downloaded; and
 *          the keyboard works it.
 * Description: Against `dist-static/`, as static-designer.static.ts. That a
 *              folder's Save opens no box is folder.static.ts's, and the local
 *              designer's is side-bar.spec.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openScreen, select, setField } from '../support/scenario-steps';
import { chooseFrom, openMenu } from '../support/menu-bar';
import { generateButton } from '../support/side-bar';

const DOWNLOAD = 'Download .zip with generated code';
const SKETCH = 'Download Arduino sketch';

const box = (page: Page, name: string): Locator => page.getByRole('dialog', { name, exact: true });
const saveBox = (page: Page): Locator => box(page, 'Save your project');
const bar = (page: Page): Locator => page.getByRole('region', { name: 'Demo' });
const statusSave = (page: Page): Locator => page.locator('.status-item.unsaved-save');
const canvasSave = (page: Page): Locator => page.locator('.canvas-save');

// openDemo
// Loads the demo on a sample and waits for its first live frame.
async function openDemo(page: Page, sample: string): Promise<void> {
  await page.goto(`./?sample=${sample}`);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// moveLabel
// An edit: the first sample's label, to another y.
async function moveLabel(page: Page, y: string): Promise<void> {
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', y);
}

// downloaded
// The bytes of the zip that something downloads.
//   start — what starts it
async function downloaded(page: Page, start: () => Promise<void>): Promise<Buffer> {
  const download = page.waitForEvent('download');
  await start();
  return readFileSync(await (await download).path());
}

test('Generate opens the box, by mouse and by keyboard; focus stays in it and goes back; its zip is the bar’s, and its sketch the menu’s @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  const generate = generateButton(page);
  await expect(generate).toHaveAttribute('aria-haspopup', 'dialog');
  await generate.click();
  const open = box(page, 'Generate');
  await expect(open).toContainText('can’t write to your computer');
  await expect(open).toContainText('With a free account');
  await expect(open).toContainText('npx u8g2gl design');
  const join = open.getByRole('button', { name: 'Create a free account', exact: true });
  await expect(join).toBeEnabled(); // what it opens is accounts.static.ts's
  await open.getByRole('button', { name: 'Cancel' }).click();
  await expect(open).toHaveCount(0);

  // --- The keyboard: in, round, out, and back on the button ---
  await generate.focus();
  await page.keyboard.press('Enter');
  const primary = open.getByRole('button', { name: SKETCH });
  const zip = open.getByRole('button', { name: DOWNLOAD });
  await expect(primary).toBeFocused();
  for (const stop of [zip, join, open.getByRole('button', { name: 'Cancel' }), primary]) {
    await page.keyboard.press('Tab');
    await expect(stop).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  await expect(open.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
  await expect(generate).toBeFocused();

  // --- Enter downloads the sketch, the menu's own ---
  await page.keyboard.press('Enter');
  await expect(primary).toBeFocused();
  const sketch = await downloaded(page, () => page.keyboard.press('Enter'));
  // What to install follows, from either way in; Escape leaves it, and the focus goes back.
  const install = page.getByRole('dialog', { name: 'Before you compile' });
  await expect(install).toBeVisible();
  await expect(open).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(install).toHaveCount(0);
  await expect(generate).toBeFocused();
  expect(sketch.equals(await downloaded(page, () => chooseFrom(page, 'File', SKETCH)))).toBe(true);
  await install.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- The next is the zip, and the bytes are the bar's own ---
  await generate.focus();
  await page.keyboard.press('Enter');
  await expect(primary).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(zip).toBeFocused();
  const fromBox = await downloaded(page, () => page.keyboard.press('Enter'));
  await expect(open).toHaveCount(0);
  await expect(generate).toBeFocused();
  const direct = await downloaded(page, () => bar(page).getByRole('button', { name: DOWNLOAD }).click());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(fromBox.equals(direct)).toBe(true);
});

test('a project the generator refuses: the box closes and the refusal is in the bar and in Output @cross-browser', async ({ page }) => {
  for (const name of [SKETCH, DOWNLOAD]) {
    await page.goto('./?sample=empty');
    await expect(bar(page)).toBeVisible();
    await generateButton(page).click();
    await box(page, 'Generate').getByRole('button', { name }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(bar(page).getByRole('alert')).toHaveText('Generation refused: 1 error(s). Nothing was downloaded; see Problems.');
    await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'Output' })).toBeVisible();
  }
});

test('Save keeps a project the generator refuses: the same box offers it without the C++, and the zip opens again @cross-browser', async ({ page }) => {
  await page.goto('./?sample=empty');
  await expect(bar(page)).toBeVisible();
  await page.getByRole('button', { name: 'New screen…' }).click();
  await page.keyboard.type('unfinished');
  await page.keyboard.press('Enter');
  await expect(statusSave(page)).toBeVisible();
  await page.keyboard.press('ControlOrMeta+s');
  const primary = saveBox(page).getByRole('button', { name: DOWNLOAD });
  await expect(primary).toBeFocused();
  await page.keyboard.press('Enter');

  // --- Refused: the box stays, says why, and Enter takes the project ---
  await expect(saveBox(page).getByRole('alert')).toContainText('without the C++');
  const project = saveBox(page).getByRole('button', { name: 'Download project', exact: true });
  await expect(project).toBeFocused();
  const zip = await downloaded(page, () => page.keyboard.press('Enter'));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(bar(page).getByRole('alert')).toHaveCount(0);
  await expect(statusSave(page)).toHaveCount(0);
  expect(zip.toString('latin1')).toContain('screens/screen_unfinished.xml');
  expect(zip.toString('latin1')).not.toContain('/generated/');

  // --- The zip opens here again ---
  await page.goto('./?open=zip');
  await page.locator('input[type="file"]').setInputFiles({ name: 'unfinished.zip', mimeType: 'application/zip', buffer: zip });
  await expect(page.getByRole('complementary', { name: 'Project', exact: true })).toContainText('screen_unfinished.xml');

  // --- Cancelled after a refusal, the box starts afresh ---
  await page.goto('./?sample=empty');
  await bar(page).getByRole('button', { name: 'Keep this project' }).click();
  await box(page, 'Keep this project').getByRole('button', { name: DOWNLOAD }).click();
  await expect(box(page, 'Keep this project').getByRole('button', { name: 'Download project', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await bar(page).getByRole('button', { name: 'Keep this project' }).click();
  await expect(box(page, 'Keep this project').getByRole('button', { name: DOWNLOAD })).toBeFocused();
});

test('every Save opens the box, stays live until the changes are downloaded, and then waits for the next edit @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');

  // --- Nothing to save: nothing opens ---
  await expect(canvasSave(page)).toBeDisabled();
  await expect(statusSave(page)).toHaveCount(0);
  await expect((await openMenu(page, 'File')).getByRole('menuitem', { name: 'Save project…' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+s');
  await page.keyboard.press('ControlOrMeta+Alt+KeyS');
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- Each way in, each cancelled: the tab has the edit, and Save is still there ---
  await moveLabel(page, '3');
  await expect(statusSave(page)).toHaveText('● Not downloaded · Save');
  const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
    ['⌘S', () => page.keyboard.press('ControlOrMeta+s')],
    ['⌘⌥S', () => page.keyboard.press('ControlOrMeta+Alt+KeyS')],
    ['the toolbar', () => canvasSave(page).click()],
    ['the status bar', () => statusSave(page).click()],
    ['the Menu', () => chooseFrom(page, 'File', 'Save project…')],
  ];
  for (const [way, press] of ways) {
    await press();
    await expect(saveBox(page), way).toBeVisible();
    await expect(saveBox(page)).toContainText('can’t save to your computer');
    await expect(page.locator('.sidebar .file.dirty'), `${way} saved into the tab first`).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(saveBox(page), way).toHaveCount(0);
    await expect(canvasSave(page), way).toBeEnabled();
    await expect(statusSave(page), way).toBeVisible();
  }

  // --- The shortcut, then Enter, is a save: the last edit is in the zip ---
  await moveLabel(page, '5');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(saveBox(page).getByRole('button', { name: DOWNLOAD })).toBeFocused();
  const saved = await downloaded(page, () => page.keyboard.press('Enter'));
  expect(saved.toString('latin1')).toMatch(/name="label_1"[^>]*y="5"|y="5"[^>]*name="label_1"/);
  await expect(saveBox(page)).toHaveCount(0);
  await expect(canvasSave(page)).toBeDisabled();
  await expect(statusSave(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- The next edit makes it live again ---
  await moveLabel(page, '6');
  await expect(canvasSave(page)).toBeEnabled();
  await expect(statusSave(page)).toBeVisible();
});

test('a held shortcut opens one box, and does not reopen it once closed; a direct download needs none @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  await moveLabel(page, '3');
  // Auto-repeat, as a held key sends it.
  const press = (repeat: boolean): Promise<void> =>
    page.evaluate((again) => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, repeat: again, bubbles: true, cancelable: true }));
    }, repeat);
  await press(false);
  for (let i = 0; i < 8; i += 1) await press(true);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 8; i += 1) await press(true);
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- The bar's own download: no box, and nothing left unsaved ---
  await moveLabel(page, '4');
  await downloaded(page, () => bar(page).getByRole('button', { name: DOWNLOAD }).click());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.sidebar .file.dirty')).toHaveCount(0);
  await expect(canvasSave(page)).toBeDisabled();
});

test('at 1024 by 768, with wider fonts than a Mac’s, each box fits the window @cross-browser', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDemo(page, 'smoke');
  // Letter spacing widens every font alike, so this does not depend on which are installed.
  await page.addStyleTag({ content: '* { letter-spacing: 1px !important; }' });
  await moveLabel(page, '3');
  const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
    ['Generate', () => generateButton(page).click()],
    ['Save your project', () => canvasSave(page).click()],
    ['Keep this project', () => bar(page).getByRole('button', { name: 'Keep this project' }).click()],
  ];
  for (const [name, press] of ways) {
    await press();
    const open = box(page, name);
    await expect(open).toBeInViewport({ ratio: 1 });
    expect(await open.evaluate((element) => {
      const outer = element.getBoundingClientRect();
      return Array.from(element.querySelectorAll('*')).filter((child) => {
        const inner = child.getBoundingClientRect();
        return inner.left < outer.left || inner.right > outer.right || inner.bottom > outer.bottom;
      }).length;
    }), `${name}: nothing sticks out`).toBe(0);
    await page.keyboard.press('Escape');
  }
});
