/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/align-resize-png.spec.ts
 * Purpose: One element lined up from the toolbar, a resize from the middle
 *          with Alt pressed and let go during the drag, and the screen saved
 *          as a PNG (ui_spec §8), as an author does each.
 * Description: The departures project with a second, small screen, in a window
 *              wide enough to press a handle and not its neighbour.
 */

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './support/menu-bar';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, devicePoint, litIn, nextFrames, openFile, openShell, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const FILE = 'screens/screen_other.xml';
const BOX = '<u8g2gl_box name="alone" x="60" y="22" width="21" height="11" filled="true" />';
const INNER = '<u8g2gl_box name="inner" x="2" y="2" width="10" height="10" filled="true" />';
const CENTRED = '<u8g2gl_box name="mid" hcenter="true" y="50" width="20" height="10" filled="true" />';
const SCREEN = `<screen name="other">\n  <view>\n    ${BOX}\n    <u8g2gl_obj name="holder" x="180" y="4" width="50" height="40">\n      ${INNER}\n    </u8g2gl_obj>\n    ${CENTRED}\n  </view>\n</screen>\n`;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the small screen, animation frozen, and waits until it is drawn. */
async function open(page: Page): Promise<void> {
  session = await startDesign({ files: { [FILE]: SCREEN } });
  await page.setViewportSize({ width: 2600, height: 900 });
  await openShell(page, session.url);
  await openFile(page, FILE);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has('mid'))).toBe(true);
  await page.getByRole('button', { name: /live/ }).click();
  await nextFrames(page, 2);
}

const text = (page: Page): Promise<string> => bufferText(page, FILE);
const names = async (page: Page): Promise<readonly string[]> => (await selectedNames(page)).names;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Clicks, then lets the frame follow. */
async function click(page: Page, x: number, y: number): Promise<void> {
  await clickCanvas(page, x, y);
  await nextFrames(page, 2);
}

test('one selected element lines up with the display, and one in a container with the container @cross-browser', async ({ page }) => {
  await open(page);
  await click(page, 65, 27);
  await expect(button(page, 'Distribute horizontally')).toBeDisabled();
  await button(page, 'Align to the right edge of the display').click();
  expect(await text(page)).toContain('name="alone" x="235" y="22"');
  await button(page, 'Align to the vertical centre of the display').click();
  expect(await text(page)).toMatch(/name="alone" x="235" y="2[67]"/);
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => text(page)).toBe(SCREEN);

  // The first click picks the container, the second what is in it.
  await page.keyboard.press('Escape');
  await click(page, 186, 10);
  expect(await names(page)).toEqual(['holder']);
  await click(page, 186, 10);
  expect(await names(page)).toEqual(['inner']);
  await button(page, "Align to the bottom edge of 'holder'").click();
  expect(await text(page)).toContain('name="inner" x="2" y="30"');
});

test('Alt makes a resize go from the middle at once, for as long as it is held @cross-browser', async ({ page }) => {
  await open(page);
  await click(page, 65, 27);
  const line = async (): Promise<string> => /name="alone" ([^/]*) filled/.exec(await text(page))![1]!;
  // The middle of the right-hand edge, then 10 pixels out.
  const from = await devicePoint(page, 81, 27);
  const to = await devicePoint(page, 91, 27);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await nextFrames(page, 2);
  const plain = await line();
  const width = Number(/width="(\d+)"/.exec(plain)![1]);
  expect(plain).toBe(`x="60" y="22" width="${width}" height="11"`);
  expect(width).toBeGreaterThan(27);
  const grown = width - 21;

  // Only the key moves; the pointer stays where it is.
  await page.keyboard.down('Alt');
  await expect.poll(line).toBe(`x="${60 - grown}" y="22" width="${21 + 2 * grown}" height="11"`);
  await page.keyboard.up('Alt');
  await expect.poll(line).toBe(plain);
  await page.keyboard.down('Alt');
  await page.mouse.up();
  await page.keyboard.up('Alt');
  expect(await line()).toBe(`x="${60 - grown}" y="22" width="${21 + 2 * grown}" height="11"`);
  // No copy was made, and the whole drag is one step.
  expect(await names(page)).toEqual(['alone']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => text(page)).toBe(SCREEN);
});

test('a centred element says to hold Alt, and then resizes about its centre', async ({ page }) => {
  await open(page);
  await click(page, 128, 55);
  expect(await names(page)).toEqual(['mid']);
  const from = await devicePoint(page, 138, 55);
  const to = await devicePoint(page, 146, 55);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.locator('.canvas-tip')).toContainText('hold Alt to resize it from its middle');
  expect(await text(page)).toBe(SCREEN);
  await page.keyboard.down('Alt');
  await expect(page.locator('.canvas-tip')).toBeHidden();
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const width = Number(/name="mid" hcenter="true" y="50" width="(\d+)" height="10"/.exec(await text(page))![1]);
  expect(width).toBeGreaterThan(30);
  expect(width % 2).toBe(0);
});

/** Chooses a size under File, Save as PNG, and returns the file. */
async function savePng(page: Page, entry: string, size: RegExp): Promise<{ name: string; bytes: Buffer }> {
  await openMenu(page, 'File');
  await page.getByRole('menuitem', { name: entry, exact: true }).click();
  const started = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: size }).click();
  const download = await started;
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

/** A PNG's size and how many of its pixels are lit. */
function read(bytes: Buffer): { width: number; height: number; lit: number } {
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  let lit = 0;
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12) {
    if (bytes.toString('latin1', at + 4, at + 8) !== 'IDAT') continue;
    const rows = inflateSync(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) lit += (rows[y * (1 + Math.ceil(width / 8)) + 1 + (x >> 3)]! >> (7 - (x & 7))) & 1;
    }
  }
  return { width, height, lit };
}

test('the View menu saves the screen as a PNG, with anything hidden by the eye in it @cross-browser', async ({ page }) => {
  await open(page);
  const everything = { x: 0, y: 0, width: 256, height: 64 };
  const lit = await litIn(page, everything);
  const one = await savePng(page, 'Save as PNG', /^1×/);
  expect(one.name).toBe('other.png');
  expect(read(one.bytes)).toEqual({ width: 256, height: 64, lit });
  expect(read((await savePng(page, 'Save as PNG', /^4×/)).bytes)).toEqual({ width: 1024, height: 256, lit: lit * 16 });

  // --- Hidden: gone from the canvas, still in the picture, and gone from the canvas after it ---
  await page.locator('.element-tree [role="treeitem"][data-name="alone"] > .element-row .eye').click();
  await expect.poll(() => litIn(page, everything)).toBeLessThan(lit);
  const hidden = await litIn(page, everything);
  const again = await savePng(page, 'Save as PNG (with hidden elements)', /^1×/);
  expect(again.bytes.equals(one.bytes)).toBe(true);
  await nextFrames(page, 3);
  expect(await litIn(page, everything)).toBe(hidden);
});
