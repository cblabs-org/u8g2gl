/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/polygon.spec.ts
 * Purpose: Drawing a polygon without writing XML (ui_spec §8): a star made
 *          from the Palette's starting shape with the mouse alone; a corner
 *          chosen and deleted, refused at three, moved by an arrow and let go
 *          by Esc; and the property panel's list of corners doing the same.
 * Description: A screen of the test's own beside the departures project. The
 *              handles are pressed where the overlay draws them; the text is
 *              read back from the Monaco model.
 */

import { expect, test, type Page } from '@playwright/test';
import { edgeHandles } from '../src/editing/corners';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, dragCanvas, dropTag, nextFrames, openFile, openShell, scrollToStart, selectedNames } from './support/shell';

const SHAPES = 'screens/screen_shapes.xml';

/** A box of 60 by 30 at (20, 10): its corners are (20, 10), (80, 10), (80, 40) and (20, 40). */
const BOX = '<u8g2gl_polygon name="p" x="20" y="10" points="0,0 60,0 60,30 0,30" />';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// open
// A screen holding `element` on the canvas, in a project that declares the
// schema the polygon came with.
async function open(page: Page, element: string): Promise<void> {
  const text = ['<?xml version="1.0" encoding="UTF-8"?>', '<screen name="shapes">', '    <view>', `        ${element}`, '    </view>', '</screen>', ''].join('\n');
  session = await startDesign({ files: { [SHAPES]: text } });
  await openShell(page, session.url);
  await openFile(page, SHAPES);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('shapes');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
}

/** What the polygon's `points` say in the buffer. */
async function points(page: Page): Promise<string> {
  return /points="([^"]*)"/.exec(await bufferText(page, SHAPES))?.[1] ?? '';
}

// edgeHandle
// The pixel an edge's handle is drawn on, by the corner the edge starts from:
// where it sits depends on the zoom the canvas opened at.
async function edgeHandle(page: Page, corners: readonly (readonly [number, number])[], after: number): Promise<readonly [number, number]> {
  const canvas = page.locator('.canvas-frame canvas.frame');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('the frame canvas is not laid out');
  const scale = box.width / (await canvas.evaluate((element: HTMLCanvasElement) => element.width));
  const handle = edgeHandles(corners.map(([x, y]) => ({ x, y })), scale).find((candidate) => candidate.after === after);
  if (handle === undefined) throw new Error(`the edge after corner ${after + 1} has no handle at ${scale}: ${JSON.stringify(corners)}`);
  return [handle.x, handle.y];
}

// drag
// A press on one pixel dragged to another, and the frame that shows it.
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number]): Promise<void> {
  await dragCanvas(page, from, to);
  await nextFrames(page, 2);
}

test('corners are dragged, added from an edge, chosen and deleted, each as one undo stop @cross-browser', async ({ page }) => {
  await open(page, BOX);
  await clickCanvas(page, 50, 25);
  await expect.poll(async () => (await selectedNames(page)).names).toEqual(['p']);
  await nextFrames(page, 2);

  // --- A corner drags alone ---
  await drag(page, [80, 40], [90, 45]);
  await expect.poll(() => points(page)).toBe('0,0 60,0 70,35 0,30');

  // --- The handle on the right edge, from (80, 10) to (90, 45), adds one ---
  await drag(page, await edgeHandle(page, [[20, 10], [80, 10], [90, 45], [20, 40]], 1), [100, 27]);
  await expect.poll(() => points(page)).toBe('0,0 60,0 80,17 70,35 0,30');

  // --- The corner just added is the chosen one: an arrow moves it, and Delete removes it, not the shape ---
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => points(page)).toBe('0,0 60,0 79,17 70,35 0,30');
  await nextFrames(page, 2);
  await page.keyboard.press('Delete');
  await expect.poll(() => points(page)).toBe('0,0 60,0 70,35 0,30');
  await nextFrames(page, 2);
  await page.keyboard.press('Delete');
  await expect.poll(() => points(page)).toBe('0,0 70,35 0,30');
  await nextFrames(page, 2);

  // --- Three corners are as few as there can be ---
  await page.keyboard.press('Delete');
  await expect(page.locator('.canvas-tip')).toContainText('at least 3 corners');
  expect(await points(page)).toBe('0,0 70,35 0,30');

  // --- Esc lets the corner go and keeps the shape; Delete then deletes the shape ---
  await page.keyboard.press('Escape');
  expect((await selectedNames(page)).names).toEqual(['p']);
  await page.keyboard.press('Delete');
  await expect.poll(() => bufferText(page, SHAPES)).not.toContain('u8g2gl_polygon');

  // --- Six changes, one stop each ---
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('ControlOrMeta+z');
    await nextFrames(page, 1);
  }
  await expect.poll(() => points(page)).toBe('0,0 60,0 60,30 0,30');
});

test('a star is drawn from the Palette’s starting shape with the mouse alone @cross-browser', async ({ page }) => {
  await open(page, '<u8g2gl_box name="ground" x="0" y="62" width="128" height="2" />');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_polygon', 50, 20);
  await expect.poll(() => points(page)).toBe('8,0 16,6 13,15 3,15 0,6');
  // Close enough to tell the handles of so small a shape apart.
  await page.getByRole('combobox', { name: 'Zoom' }).selectOption('4');
  await nextFrames(page, 2);
  await scrollToStart(page);

  // --- The box's corner makes it larger, then each edge is pulled in to make the five dents ---
  const corners = async (): Promise<[number, number][]> => {
    const [, x, y] = /x="(\d+)" y="(\d+)" points/.exec(await bufferText(page, SHAPES)) ?? [];
    return (await points(page)).split(' ').map((corner) => corner.split(',').map(Number)).map(([cx = 0, cy = 0]) => [cx + Number(x), cy + Number(y)]);
  };
  const canvas = page.locator('.canvas-frame canvas.frame');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('the frame canvas is not laid out');
  const scale = box.width / (await canvas.evaluate((element: HTMLCanvasElement) => element.width));
  // A click on the shape first: Playwright's WebKit loses the press after any drag and drop.
  await page.mouse.click(box.x + 58 * scale, box.y + 28 * scale);
  const first = await corners();
  const right = Math.max(...first.map(([x]) => x));
  const bottom = Math.max(...first.map(([, y]) => y));
  await page.mouse.move(box.x + (right + 1) * scale, box.y + (bottom + 1) * scale);
  await page.mouse.down();
  await page.mouse.move(box.x + (right + 23) * scale, box.y + (bottom + 23) * scale, { steps: 8 });
  await page.mouse.up();
  await nextFrames(page, 2);
  for (let edge = 0; edge < 5; edge++) {
    const now = await corners();
    const centre = [0, 1].map((axis) => first.reduce((sum, corner) => sum + (corner[axis] ?? 0), 0) / 5 + 11);
    const [x, y] = await edgeHandle(page, now, edge * 2);
    await drag(page, [x, y], [Math.round((x + (centre[0] ?? 0)) / 2), Math.round((y + (centre[1] ?? 0)) / 2)]);
    await expect.poll(async () => (await corners()).length, `edge ${edge + 1}, pressed at ${x},${y} of ${JSON.stringify(now)}`).toBe(6 + edge);
  }
  expect((await points(page)).split(' ')).toHaveLength(10);
  await page.locator('.canvas-frame').screenshot({ path: test.info().outputPath('star.png') });
});

test('the property panel lists the corners: edit, add, remove and reorder @cross-browser', async ({ page }) => {
  await open(page, BOX);
  await clickCanvas(page, 50, 25);
  const list = page.getByRole('list', { name: 'points' });
  await expect(list.getByRole('listitem')).toHaveCount(4);

  const x = list.getByRole('textbox', { name: 'Corner 3 x' });
  await x.fill('66');
  await x.press('Enter');
  await expect.poll(() => points(page)).toBe('0,0 60,0 66,30 0,30');
  await list.getByRole('textbox', { name: 'Corner 4 y' }).press('ArrowUp');
  await expect.poll(() => points(page)).toBe('0,0 60,0 66,30 0,31');

  // --- A number it cannot hold is marked and not written ---
  await x.fill('6.5');
  await expect(x).toHaveAttribute('aria-invalid', 'true');
  await x.press('Enter');
  expect(await points(page)).toBe('0,0 60,0 66,30 0,31');
  await x.press('Escape');

  await list.getByRole('button', { name: 'Add a corner after corner 1' }).click();
  await expect.poll(() => points(page)).toBe('0,0 30,0 60,0 66,30 0,31');
  await list.getByRole('button', { name: 'Move corner 2 down' }).click();
  await expect.poll(() => points(page)).toBe('0,0 60,0 30,0 66,30 0,31');
  await list.getByRole('button', { name: 'Remove corner 3' }).click();
  await list.getByRole('button', { name: 'Remove corner 2' }).click();
  await expect.poll(() => points(page)).toBe('0,0 66,30 0,31');
  await expect(list.getByRole('button', { name: 'Remove corner 1' })).toBeDisabled();
});
