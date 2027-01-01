/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/clipboard.spec.ts
 * Purpose: Copy, cut and paste with the canvas or the element tree holding the
 *          keyboard (ui_spec §8), through the system clipboard: within a
 *          screen, to another screen and to the XML editor; what a paste with
 *          problems and a refused one say; and that text elsewhere on the page
 *          keeps the browser's own copy and paste.
 * Description: Real key presses in all three engines, so the browser itself
 *              raises the clipboard events. The key is the platform's own,
 *              ⌘ on a Mac and Ctrl elsewhere: a browser takes no other for
 *              its clipboard. A headless browser has a clipboard of its own, so
 *              the machine's is left alone.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, litIn, openFile, openShell, placeCaret, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const DEPARTURES = 'screens/screen_departures.xml';
const OTHER = 'screens/screen_other.xml';
const GROUP = [
  '    <u8g2gl_obj name="group" x="40" y="10" width="60" height="30">',
  '      <!-- the needle -->',
  '      <u8g2gl_box name="needle" x="2" y="2" width="20" height="20" />',
  '    </u8g2gl_obj>',
].join('\n');
const other = (elements: string): string => `<screen name="other">\n  <view>\n${elements}\n  </view>\n</screen>\n`;
const BOX = '    <u8g2gl_box name="far" x="200" y="40" width="10" height="10" />';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the project with its second screen shown, animation frozen. */
async function open(page: Page): Promise<void> {
  session = await startDesign({ files: { [OTHER]: other(`${GROUP}\n${BOX}`) } });
  await openShell(page, session.url);
  await show(page, OTHER, 'needle');
  await page.getByRole('button', { name: /live/ }).click();
}

/** Opens a screen and waits until the canvas has drawn `name` on it. */
async function show(page: Page, file: string, name: string): Promise<void> {
  await openFile(page, file);
  await expect.poll(() => page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has(name), name)).toBe(true);
}

/** Puts `text` on the clipboard with the browser's own copy, as from another page. */
async function onClipboard(page: Page, text: string): Promise<void> {
  await page.evaluate((text) => {
    const area = document.createElement('textarea');
    area.id = 'elsewhere';
    area.value = text;
    document.body.append(area);
    area.select();
  }, text);
  await page.keyboard.press('ControlOrMeta+c');
  await page.evaluate(() => document.getElementById('elsewhere')?.remove());
}

const canvas = (page: Page) => page.locator('.canvas-frame');
const note = (page: Page) => page.locator('.canvas-note');

test('a container with its children is cut from one screen and pasted on another unchanged, and each is one undo @cross-browser', async ({ page }) => {
  await open(page);
  const before = await bufferText(page, OTHER);
  // Beside the needle, inside its container.
  await clickCanvas(page, 90, 30);
  expect((await selectedNames(page)).names).toEqual(['group']);
  await page.keyboard.press('ControlOrMeta+x');
  expect(await bufferText(page, OTHER)).toBe(other(BOX));

  await show(page, DEPARTURES, 'sys_clock');
  const departures = await bufferText(page, DEPARTURES);
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  const pasted = await bufferText(page, DEPARTURES);
  expect(pasted).toBe(departures.replace('    </view>', `${GROUP.replace(/^ {4}/gm, '        ')}\n    </view>`));
  expect(await selectedNames(page)).toEqual({ file: DEPARTURES, names: ['group'] });
  await expect(note(page)).toHaveCount(0);

  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, DEPARTURES)).toBe(departures);
  await show(page, OTHER, 'far');
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, OTHER)).toBe(before);
});

test('a copy pastes a step away on its own screen, from the tree too, and as text in the XML @cross-browser', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 205, 45);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  expect(await bufferText(page, OTHER)).toContain('<u8g2gl_box name="box_1" x="208" y="48" width="10" height="10" />');
  expect((await selectedNames(page)).names).toEqual(['box_1']);

  // In the tree: a cut takes the row with the keyboard, which stays in the tree for the paste.
  const row = (name: string) => page.locator(`.element-tree[data-file="${OTHER}"] [role="treeitem"][data-name="${name}"]`);
  await row('box_1').locator('.element-row').first().click();
  await page.keyboard.press('ControlOrMeta+x');
  await expect(row('box_1')).toHaveCount(0);
  await expect(page.locator('.element-tree :focus')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(row('box_1')).toHaveCount(1);

  // In the XML editor the same clipboard is text.
  await placeCaret(page, OTHER, '  </view>');
  await page.keyboard.press('ControlOrMeta+v');
  expect((await bufferText(page, OTHER)).match(/name="box_1"/g)).toHaveLength(2);
});

test('a paste with problems lands and names each; an impossible one says why and changes nothing @cross-browser', async ({ page }) => {
  await open(page);
  const before = await bufferText(page, OTHER);
  await onClipboard(page, '<u8g2gl_label name="l1" x="0" y="0" width="40" height="10" font="small_9" text="Hi"><style name="alert" /></u8g2gl_label>');
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(note(page)).toContainText('Pasted with 2 problems: ');
  await expect(note(page)).toContainText('no font "small_9"');
  await expect(note(page)).toContainText('no style "alert"');
  expect((await selectedNames(page)).names).toEqual(['l1']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, OTHER)).toBe(before);
  await expect(note(page)).toHaveCount(0);

  await onClipboard(page, other(BOX));
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(note(page)).toContainText('Not pasted: <screen> is not an element a <view> can hold');
  expect(await bufferText(page, OTHER)).toBe(before);
  await note(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(note(page)).toHaveCount(0);
  await expect(canvas(page)).toBeFocused();
});

test('text left selected elsewhere does not take the canvas’s copy, and a text field keeps its own @cross-browser', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 205, 45);
  await page.evaluate(() => getSelection()?.selectAllChildren(document.querySelector('.canvas-toolbar .screen-name')!));
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+c');
  const x = page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="width"] input').first();
  const before = await bufferText(page, OTHER);
  await x.click();
  await x.fill('');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(x).toHaveValue(/^<u8g2gl_box name="far"/);
  await page.keyboard.press('Escape');
  expect(await bufferText(page, OTHER)).toBe(before);
});

test('the canvas stays live with a widget the project lacks and a missing subject on it @cross-browser', async ({ page }) => {
  await open(page);
  await onClipboard(
    page,
    '<wd_dial name="dial" x="120" y="4" width="70" height="24" bind_value="speed" />\n<u8g2gl_label name="l1" x="120" y="40" width="60" height="10" font="u8g2_font_6x10_mr" text="Hi" bind_text="speed" />',
  );
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(note(page)).toContainText('no widget <wd_dial> (add it to the project, or remove the element)');
  await expect(note(page)).toContainText('no subject "speed"');
  const box = (): Promise<unknown> => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().get('dial'));
  await expect.poll(box).toEqual({ x: 120, y: 4, width: 70, height: 24 });
  await expect(canvas(page)).toHaveAttribute('data-stale', 'false');
  if (process.env.PEEK) await page.screenshot({ path: process.env.PEEK });
  // Both are elements like any other: the box moves, and the label still shows its text.
  expect(await litIn(page, { x: 120, y: 40, width: 60, height: 10 })).toBeGreaterThan(0);
  await clickCanvas(page, 150, 16);
  await page.keyboard.press('ArrowDown');
  await expect.poll(box).toEqual({ x: 120, y: 5, width: 70, height: 24 });
  await expect(canvas(page)).toHaveAttribute('data-stale', 'false');
});

test('a byte array copied as text opens the import window; words that hold none are refused as before @cross-browser', async ({ page }) => {
  await open(page);
  const before = await bufferText(page, OTHER);
  const window = page.getByRole('dialog', { name: 'Import a picture' });
  await onClipboard(page, 'static const unsigned char dot_bits[] = { 0x01, 0x03, 0x07, 0x0f, 0x1f, 0x3f, 0x7f, 0xff };');
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(window).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(window).toHaveCount(0);
  expect(await bufferText(page, OTHER)).toBe(before);

  await onClipboard(page, 'just some words');
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(note(page)).toContainText('Not pasted: ');
  await expect(window).toHaveCount(0);
  expect(await bufferText(page, OTHER)).toBe(before);
});

test('a picture on the system clipboard is pasted as a picture @cross-browser', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test put a picture on its clipboard without a prompt');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.evaluate(async () => {
    const drawing = new OffscreenCanvas(16, 8);
    drawing.getContext('2d')!.fillRect(0, 0, 8, 8);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': await drawing.convertToBlob({ type: 'image/png' }) })]);
  });
  await canvas(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByRole('dialog', { name: 'Import a picture' })).toBeVisible();
});
