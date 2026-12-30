/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/order-group-lock.spec.ts
 * Purpose: Order, group and lock as an author uses them (ui_spec §8): the
 *          keys on the canvas and in the element tree, a group picked and
 *          moved as one, rows dragged in the tree, and a locked element that
 *          no gesture, key or menu entry on the canvas changes.
 * Description: The departures project with a second, small screen, where a letter
 *              drawn dark on a lit box shows only while it is in front of it.
 *              The window is wide, so the canvas is large enough to press an
 *              element clear of the selection's handles.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, canvasPixels, clickCanvas, devicePoint, dragCanvas, litIn, nextFrames, openFile, openShell, selectedNames } from './support/shell';
import { canvasGeometry } from './support/scenario-read';
import type { TestHandle } from '../src/test-hooks';

const FILE = 'screens/screen_other.xml';
const LIT = '    <u8g2gl_box name="lit" x="20" y="10" width="20" height="20" filled="true" />';
const DARK = '    <u8g2gl_label name="dark" x="30" y="20" width="20" height="20" font="u8g2_font_6x10_mr" text="A" style_draw_color="0" />';
const FAR = '    <u8g2gl_box name="far" x="200" y="20" width="10" height="10" filled="true" />';
const screen = (...rows: string[]): string => `<screen name="other">\n  <view>\n${rows.join('\n')}\n  </view>\n</screen>\n`;
const SCREEN = screen(LIT, DARK, FAR);
/** Where the box and the letter overlap: all 100 pixels are lit while the box is in front. */
const OVERLAP = { x: 30, y: 20, width: 10, height: 10 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the small screen, animation frozen, and waits until it is drawn. */
async function open(page: Page, text = SCREEN): Promise<void> {
  session = await startDesign({ files: { [FILE]: text } });
  await page.setViewportSize({ width: 2600, height: 900 });
  await openShell(page, session.url);
  await openFile(page, FILE);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has('far'))).toBe(true);
  const canvas = await canvasGeometry(page);
  expect(canvas.width / canvas.deviceWidth).toBeGreaterThanOrEqual(3);
  await page.getByRole('button', { name: /live/ }).click();
  await nextFrames(page, 2);
}

const text = (page: Page): Promise<string> => bufferText(page, FILE);
const names = async (page: Page): Promise<readonly string[]> => (await selectedNames(page)).names;
/** An element row's own line. */
const row = (page: Page, name: string) => page.locator(`.element-tree [role="treeitem"][data-name="${name}"] > .element-row`);

/** Clicks, then lets the frame and the element rows follow. */
async function click(page: Page, x: number, y: number, modifiers: 'Shift'[] = []): Promise<void> {
  await clickCanvas(page, x, y, modifiers);
  await nextFrames(page, 2);
}

/** Chooses one entry of the Edit menu. */
async function choose(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('menu', { name: 'Edit' }).getByRole('menuitem', { name: label, exact: true }).click();
  await nextFrames(page, 2);
}

/** Drags one row onto a part of another: 0 is its top edge, 1 its bottom. */
async function dragRow(page: Page, from: string, to: string, part: number): Promise<void> {
  const source = await row(page, from).boundingBox();
  const target = await row(page, to).boundingBox();
  if (source === null || target === null) throw new Error('a row is not shown');
  await page.mouse.move(source.x + 60, source.y + source.height / 2);
  await page.mouse.down();
  const y = target.y + target.height * part;
  await page.mouse.move(target.x + 60, y, { steps: 6 });
  // Once more on the spot, as dropTag() does: WebKit's first move only enters.
  await page.mouse.move(target.x + 61, y);
  await page.mouse.up();
  await nextFrames(page, 3);
}

test('the bracket keys change what is drawn over what, on the canvas and in the tree @cross-browser', async ({ page }) => {
  await open(page);
  expect(await litIn(page, OVERLAP)).toBeLessThan(100);
  await click(page, 22, 12);
  expect(await names(page)).toEqual(['lit']);
  await page.keyboard.press(']');
  await expect.poll(() => litIn(page, OVERLAP)).toBe(100);
  expect(await text(page)).toBe(screen(DARK, LIT, FAR));
  await page.keyboard.press('[');
  await expect.poll(() => litIn(page, OVERLAP)).toBeLessThan(100);

  await row(page, 'lit').click();
  await page.keyboard.press('Shift+BracketRight');
  expect(await text(page)).toBe(screen(DARK, FAR, LIT));
  await page.keyboard.press('Shift+BracketLeft');
  expect(await text(page)).toBe(SCREEN);
  // Delete is one of the tree's keys too, and leaves the keyboard there for Undo.
  await page.keyboard.press('Delete');
  expect(await text(page)).toBe(screen(DARK, FAR));
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => text(page)).toBe(SCREEN);
});

for (const [keyboard, mod] of [
  ['Mac', 'Meta'],
  ['Windows', 'Control'],
] as const) {
  test(`grouped elements move as one and ungroup where they are, ${keyboard} keys @cross-browser`, async ({ page }) => {
    await open(page);
    const before = await canvasPixels(page);
    await click(page, 22, 12);
    await click(page, 45, 35, ['Shift']);
    await page.keyboard.press(`${mod}+g`);
    await nextFrames(page, 3);
    expect(await names(page)).toEqual(['group_1']);
    expect(await text(page)).toContain('<u8g2gl_obj name="group_1" x="20" y="10" width="30" height="30">');
    expect(await canvasPixels(page)).toBe(before);

    // --- A press on it moves all of it; a click then goes inside ---
    await page.keyboard.press('Escape');
    await dragCanvas(page, [22, 12], [82, 16]);
    await nextFrames(page, 2);
    expect(await names(page)).toEqual(['group_1']);
    expect(await text(page)).toContain('<u8g2gl_box name="lit" x="0" y="0"');
    expect(await litIn(page, { x: 20, y: 10, width: 10, height: 30 })).toBe(0);
    await click(page, 82, 16);
    expect(await names(page)).toEqual(['lit']);
    await click(page, 107, 41);
    expect(await names(page)).toEqual(['dark']);
    await click(page, 205, 25);
    await click(page, 82, 16);
    expect(await names(page)).toEqual(['group_1']);

    await page.keyboard.press(`${mod}+Shift+g`);
    await nextFrames(page, 3);
    expect(await names(page)).toEqual(['lit', 'dark']);
    expect(await text(page)).not.toContain('u8g2gl_obj');
    for (let i = 0; i < 3; i++) await page.keyboard.press(`${mod}+z`);
    expect(await text(page)).toBe(SCREEN);
  });
}

test('what cannot be grouped is refused on the canvas, with the reason', async ({ page }) => {
  await open(page, screen(LIT.replace('x="20"', 'hcenter="true"'), DARK, FAR));
  await row(page, 'lit').click();
  await row(page, 'far').click({ modifiers: ['Shift'] });
  await choose(page, 'Group');
  await expect(page.locator('.canvas-note')).toContainText("Not grouped: in 'lit', x is centred");
});

test('a row dragged in the tree changes the order, and goes into a container and out again where it was @cross-browser', async ({ page }) => {
  await open(page, screen('    <u8g2gl_obj name="panel" x="0" y="0" width="100" height="60">', `  ${LIT}`, '    </u8g2gl_obj>', DARK, FAR));
  const start = await text(page);
  const pixels = await canvasPixels(page);
  await dragRow(page, 'far', 'dark', 0.1);
  await expect.poll(async () => (await text(page)).indexOf('"far"') < (await text(page)).indexOf('"dark"')).toBe(true);
  expect(await names(page)).toEqual(['far']);
  await dragRow(page, 'dark', 'panel', 0.5);
  await expect(row(page, 'dark').locator('..')).toHaveAttribute('aria-level', '2');
  expect(await canvasPixels(page)).toBe(pixels);
  await dragRow(page, 'dark', 'far', 0.1);
  await expect(row(page, 'dark').locator('..')).toHaveAttribute('aria-level', '1');
  await dragRow(page, 'far', 'dark', 0.9);
  await expect.poll(() => text(page)).toBe(start);
  // Too far right for the container.
  await dragRow(page, 'far', 'panel', 0.5);
  await expect(page.locator('.canvas-note')).toContainText("'far' does not fit inside 'panel'");
  expect(await text(page)).toBe(start);
});

test('no gesture, key or menu entry on the canvas changes a locked element, and it is never an edit @cross-browser', async ({ page }) => {
  await open(page);
  await click(page, 45, 35);
  await choose(page, 'Lock');
  const badge = page.locator('.design-locked-badge');
  await expect(badge).toContainText('1 locked');
  await expect(page.getByRole('button', { name: 'Unlock dark' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate((f) => (window as unknown as TestHandle).__u8g2gl.documents.dirty.get().has(f), FILE)).toBe(false);

  // --- Still selected: an outline with nothing to grab ---
  expect(await names(page)).toEqual(['dark']);
  const handles = await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.overlay.filter((r) => r.kind === 'selection').map((r) => r.handles));
  expect(handles).toEqual([false]);

  // --- Every way there is of changing it ---
  for (const key of ['ArrowRight', 'Shift+ArrowDown', 'Delete', ']', '[', 'Shift+BracketRight', 'Shift+BracketLeft', 'ControlOrMeta+g', 'ControlOrMeta+Shift+g', 'ControlOrMeta+d', 'ControlOrMeta+x']) {
    await page.keyboard.press(key);
    expect(await text(page), key).toBe(SCREEN);
    expect(await names(page), key).toEqual(['dark']);
  }
  await expect(page.locator('.canvas-note')).toContainText("Left alone: 'dark' is locked");
  await dragCanvas(page, [50, 40], [60, 50]); // its corner handle
  await dragCanvas(page, [45, 35], [55, 45]);
  expect(await text(page)).toBe(SCREEN);
  await dragRow(page, 'dark', 'far', 0.9);
  expect(await text(page)).toBe(SCREEN);
  await row(page, 'dark').click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.canvas-note')).toContainText("Left alone: 'dark' is locked");
  expect(await text(page)).toBe(SCREEN);

  // --- The canvas passes over it: a click lands beneath, a marquee and Select all leave it out ---
  // Off the display first: Playwright's WebKit loses the press after any drag and drop.
  await click(page, -3, -3);
  await click(page, 35, 25);
  expect(await names(page)).toEqual(['lit']);
  await dragCanvas(page, [15, 5], [60, 45]);
  expect(await names(page)).toEqual(['lit']);
  await page.keyboard.press('ControlOrMeta+a');
  expect(await names(page)).toEqual(['lit', 'far']);

  // --- A mixed selection moves without it ---
  await row(page, 'dark').click({ modifiers: ['Shift'] });
  const at = await devicePoint(page, 22, 12);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  const to = await devicePoint(page, 22, 2);
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.locator('.canvas-tip')).toContainText("'dark' is locked");
  await page.mouse.up();
  expect(await text(page)).toContain('name="dark" x="30" y="20"');
  expect(await text(page)).not.toContain('name="lit" x="20" y="10"');

  // --- Remembered, and undone from the toolbar ---
  await page.keyboard.press('ControlOrMeta+z');
  await page.reload();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await openFile(page, FILE);
  await expect(badge).toContainText('1 locked');
  await badge.getByRole('button', { name: 'Unlock all' }).click();
  await expect(badge).toHaveCount(0);
  await nextFrames(page, 2);
  await click(page, 45, 35);
  expect(await names(page)).toEqual(['dark']);
});
