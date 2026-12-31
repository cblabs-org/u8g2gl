/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/canvas-view.spec.ts
 * Purpose: Zooming and panning the canvas (ui_spec §8), in every engine: the
 *          pixel under the pointer stays there through a zoom, a pan edits and
 *          selects nothing, and every gesture on an element still lands on it
 *          afterwards.
 * Description: The departures project's 256×64 display, which is wider than the
 *              panel at the larger zooms, with a small screen of two boxes. A
 *              real trackpad cannot be driven: a pinch is stood in for by the
 *              events it sends, Ctrl and a scroll or, in Safari, its own.
 */

import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './support/menu-bar';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, devicePoint, dragCanvas, nextFrames, openFile, openShell, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const FILE = 'screens/screen_other.xml';
const SCREEN = [
  '<screen name="other">',
  '  <view>',
  '    <u8g2gl_box name="near" x="10" y="10" width="20" height="20" />',
  '    <u8g2gl_box name="far" x="200" y="20" width="16" height="16" />',
  '  </view>',
  '</screen>',
  '',
].join('\n');

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the small screen and waits until it is drawn. */
async function open(page: Page): Promise<void> {
  session = await startDesign({ files: { [FILE]: SCREEN } });
  await openShell(page, session.url);
  await openFile(page, FILE);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has('far'))).toBe(true);
}

/** The zoom on the canvas, as the status bar says it. */
const zoom = (page: Page) => page.locator('.status-bar .canvas-zoom');

/** The pixel under the pointer, as the status bar says it. */
const pointer = (page: Page) => page.locator('.status-bar .canvas-pointer');

/** Ctrl and one notch of the wheel, up to zoom in; apart from the last by more than a step's rest. */
async function notch(page: Page, up: boolean): Promise<void> {
  await page.waitForTimeout(60);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, up ? -100 : 100);
  await page.keyboard.up('Control');
}

/** How far the stage is scrolled. */
const scrolled = (page: Page) => page.locator('.canvas-stage').evaluate((stage) => ({ left: stage.scrollLeft, top: stage.scrollTop }));

test('Ctrl and a scroll keep the pixel under the pointer, in and out @cross-browser', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('4');
  const at = await devicePoint(page, 100, 32);
  // On the display's middle row, since at some of these zooms its height fits
  // and stays centred.
  await page.mouse.move(at.x, at.y);
  await expect(pointer(page)).toHaveText('100,32');
  for (const [up, factor] of [[true, 6], [true, 8], [true, 8], [false, 6], [false, 4]] as const) {
    await notch(page, up);
    await expect(zoom(page)).toHaveText(`${factor}×`);
    await expect(pointer(page)).toHaveText('100,32');
  }
  // The page itself never zoomed.
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  await expect(page.getByLabel('Zoom')).toHaveValue('4');
});

test('Safari’s own pinch zooms about the pointer @cross-browser', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('4');
  const at = await devicePoint(page, 100, 32);
  await page.mouse.move(at.x, at.y);
  const kept = await page.evaluate(({ x, y }) => {
    const stage = document.querySelector('.canvas-stage')!;
    const send = (type: string, scale: number): boolean => stage.dispatchEvent(Object.assign(new Event(type, { cancelable: true, bubbles: true }), { scale, clientX: x, clientY: y }));
    return [send('gesturestart', 1), send('gesturechange', 1.5), send('gesturechange', 2.2), send('gestureend', 2.2)];
  }, at);
  expect(kept, 'kept from the page').toEqual([false, false, false, false]);
  await expect(zoom(page)).toHaveText('8×');
  await expect(pointer(page)).toHaveText('100,32');
});

test('the keys and the View menu zoom, and the choice is remembered @cross-browser', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('Zoom')).toHaveValue('0');
  const fitted = await zoom(page).textContent();
  await clickCanvas(page, 20, 20);
  await page.getByLabel('Zoom').selectOption('3');
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('+');
  await expect(zoom(page)).toHaveText('4×');
  await page.keyboard.press('=');
  await expect(zoom(page)).toHaveText('6×');
  await page.keyboard.press('-');
  await expect(zoom(page)).toHaveText('4×');
  await page.keyboard.press('0');
  await expect(zoom(page)).toHaveText(fitted!);
  // The browser's own page zoom is left alone.
  await page.keyboard.press('Control+0');
  await openMenu(page, 'View');
  await expect(page.getByRole('menuitem', { name: 'Fit to panel' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('menuitem', { name: 'Zoom in' }).click();
  await expect(page.locator('.canvas-frame')).toBeFocused();
  const chosen = await page.getByLabel('Zoom').inputValue();
  expect(chosen).not.toBe('0');
  expect(await bufferText(page, FILE)).toBe(SCREEN);

  await page.reload();
  await expect(page.getByLabel('Zoom')).toHaveValue(chosen);
  await expect(zoom(page)).toHaveText(`${chosen}×`);
});

test('typing +, - and 0 in the XML does not zoom', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('3');
  await page.locator(`.editor-host[data-editor-path="${FILE}"] .monaco-editor`).click();
  await page.keyboard.type('+-0 ');
  await expect(zoom(page)).toHaveText('3×');
  expect(await bufferText(page, FILE)).toContain('+-0 ');
});

test('Space and a drag, or the middle button, pans over an element and changes nothing @cross-browser', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 210, 28);
  await page.getByLabel('Zoom').selectOption('8');
  await page.locator('.canvas-frame').focus();
  await nextFrames(page, 2);
  const start = await scrolled(page);
  expect(start.left, 'room to pan').toBeGreaterThan(100);
  const stage = (await page.locator('.canvas-stage').boundingBox())!;
  const from = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };

  await page.keyboard.down('Space');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 80, from.y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  expect((await scrolled(page)).left).toBe(start.left - 80);

  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(from.x + 30, from.y, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  expect((await scrolled(page)).left).toBe(start.left - 30);

  expect((await selectedNames(page)).names).toEqual(['far']);
  expect(await bufferText(page, FILE)).toBe(SCREEN);
  // Released, a press is an ordinary one again.
  await page.mouse.move(from.x, from.y);
  await expect(page.locator('.canvas-stage')).not.toHaveClass(/pan/);
});

test('a display that fits does not move, and during a drag neither zoom nor Space does anything', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('1');
  const before = await page.locator('canvas.frame').boundingBox();
  const at = await devicePoint(page, 20, 20);
  await page.keyboard.down('Space');
  await page.locator('.canvas-frame').focus();
  await dragCanvas(page, [100, 30], [160, 40]);
  await page.keyboard.up('Space');
  expect(await page.locator('canvas.frame').boundingBox()).toEqual(before);

  await page.locator('.canvas-frame').focus();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 20, at.y, { steps: 4 });
  await notch(page, true);
  await page.keyboard.press('+');
  await page.keyboard.press('Space');
  await expect(zoom(page)).toHaveText('1×');
  await page.mouse.up();
  await expect(page.locator('.canvas-stage')).not.toHaveClass(/pan/);
  expect(await bufferText(page, FILE)).not.toBe(SCREEN);
});

test('after zooming and panning, an element is selected, dragged, resized and nudged where it is drawn @cross-browser', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('6');
  const at = await devicePoint(page, 120, 28);
  await page.mouse.move(at.x, at.y);
  await notch(page, true);
  await page.locator('.canvas-frame').focus();
  await page.locator('.canvas-stage').evaluate((stage) => stage.scrollTo(stage.scrollWidth, 0));
  await nextFrames(page, 2);
  await clickCanvas(page, 208, 28);
  expect((await selectedNames(page)).names).toEqual(['far']);
  await dragCanvas(page, [208, 28], [203, 25]);
  expect(await bufferText(page, FILE)).toContain('name="far" x="195" y="17"');
  await page.keyboard.press('ArrowLeft');
  expect(await bufferText(page, FILE)).toContain('name="far" x="194" y="17"');
  // Its bottom-right handle: just past pixel (209, 32).
  await dragCanvas(page, [209.5, 32.5], [213.5, 36.5]);
  expect(await bufferText(page, FILE)).toContain('width="20" height="20" />\n  </view>');
});
