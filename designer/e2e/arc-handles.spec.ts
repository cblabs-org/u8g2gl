/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/arc-handles.spec.ts
 * Purpose: An arc on the real canvas (W-1 WO3, ui_spec §8): it is selected
 *          by the box its sweep draws, not its whole circle; a round handle at
 *          each end of the sweep drags that angle around the arc in whole
 *          degrees, as one undo stop; a box handle changes its radius with the
 *          opposite edge kept; and a bound angle refuses its handle, saying
 *          why in the property panel before any drag.
 * Description: A screen of the test's own beside the departures project,
 *              opened so the canvas draws it. Handles are found from device
 *              pixels and the frame's on-screen scale, as the overlay draws
 *              them; the text is read back from the Monaco model.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, devicePoint, nextFrames, openFile, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const ARCS = 'screens/screen_arcs.xml';

/** The quarter arc every test starts from: centre (64, 32), radius 20, 0 → 90, so its box is 64..84 × 32..52. */
const QUARTER = '<u8g2gl_arc name="dial" x="64" y="32" radius="20" start_angle="0" end_angle="90" />';

// arcScreen
// A screen holding one element, written as `element`.
function arcScreen(element: string): string {
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<screen name="arcs">', '    <view>', `        ${element}`, '    </view>', '</screen>', ''].join('\n');
}

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// open
// The screen on the canvas, with the arc selected by a click inside its box.
async function open(page: Page, element = QUARTER): Promise<void> {
  session = await startDesign({ files: { [ARCS]: arcScreen(element) } });
  await openShell(page, session.url);
  await openFile(page, ARCS);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('arcs');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await clickCanvas(page, 70, 38);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.selection.current.get().names)).toEqual(['dial']);
  await nextFrames(page, 2);
}

/** The arc's line in the buffer. */
async function dial(page: Page): Promise<string> {
  return (await bufferText(page, ARCS)).split('\n').find((line) => line.includes('name="dial"'))?.trim() ?? '';
}

// dragBy
// A press at `from` dragged by (dx, dy) device pixels, in steps, as a hand does.
async function dragBy(page: Page, from: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  const canvas = page.locator('.canvas-frame canvas.frame');
  const box = await canvas.boundingBox();
  const width = await canvas.evaluate((element: HTMLCanvasElement) => element.width);
  if (box === null) throw new Error('the frame canvas is not laid out');
  const scale = box.width / width;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx * scale, from.y + dy * scale, { steps: 8 });
  await page.mouse.up();
}

/** Undoes once on the screen's Monaco model, as ⌘Z does. */
async function undo(page: Page): Promise<void> {
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), ARCS);
}

test('an arc is selected by the box its sweep draws, and its end handle drags the end angle round, as one undo stop', async ({ page }) => {
  await open(page);
  // The quarter's box, not the whole circle's 44..84 × 12..52.
  await expect(page.locator('.selection-geometry')).toHaveText('sel 64,32 21×21');
  await expect(page.locator('.property-panel .resize-refusal')).toHaveCount(0);
  const before = await bufferText(page, ARCS);
  // The end handle sits on the arc at 90°, (64, 52); dragged to 9 o'clock.
  await dragBy(page, await devicePoint(page, 64, 52), -20, -20);
  await expect.poll(() => dial(page)).toBe('<u8g2gl_arc name="dial" x="64" y="32" radius="20" start_angle="0" end_angle="180" />');
  await expect(page.locator('.selection-geometry')).toHaveText('sel 44,32 41×21');
  await undo(page);
  expect(await bufferText(page, ARCS)).toBe(before);
});

test('the start handle drags the start angle, and a box handle changes the radius with the opposite edge kept', async ({ page }) => {
  await open(page);
  // The start handle at 0°, (84, 32), dragged down to 45°.
  await dragBy(page, await devicePoint(page, 84, 32), 0, 20);
  await expect.poll(() => dial(page)).toBe('<u8g2gl_arc name="dial" x="64" y="32" radius="20" start_angle="45" end_angle="90" />');
  await undo(page);
  await expect.poll(() => dial(page)).toBe(QUARTER);
  // The box's bottom-middle handle: one screen pixel below the box, at its middle.
  const canvas = page.locator('.canvas-frame canvas.frame');
  const frame = await canvas.boundingBox();
  const width = await canvas.evaluate((element: HTMLCanvasElement) => element.width);
  if (frame === null) throw new Error('the frame canvas is not laid out');
  const scale = frame.width / width;
  await dragBy(page, { x: frame.x + 64 * scale - 1 + 0.5 * (21 * scale + 2), y: frame.y + 32 * scale - 1 + (21 * scale + 2) }, 0, -6);
  // The box reaches nothing above the centre, so the radius takes all of it and the top edge stays at 32.
  await expect.poll(() => dial(page)).toBe('<u8g2gl_arc name="dial" x="64" y="32" radius="14" start_angle="0" end_angle="90" />');
  await expect(page.locator('.selection-geometry')).toHaveText('sel 64,32 15×15');
});

test('a bound angle says why its handle cannot drag it, before any drag, and writes nothing', async ({ page }) => {
  await open(page, '<u8g2gl_arc name="dial" x="64" y="32" radius="20" start_angle="0" end_angle="90" bind_end_angle="box_fill" />');
  await expect(page.locator('.property-panel .resize-refusal')).toHaveText("Can't resize: end_angle is bound to `box_fill`");
  const before = await bufferText(page, ARCS);
  await dragBy(page, await devicePoint(page, 64, 52), -20, -20);
  await nextFrames(page, 2);
  expect(await bufferText(page, ARCS)).toBe(before);
});

test('a whole ring dropped with no angles has both handles at 3 o’clock: the end is on top, and dragging both opens it', async ({ page }) => {
  await open(page, '<u8g2gl_arc name="dial" x="64" y="32" radius="8" />');
  await dragBy(page, await devicePoint(page, 72, 32), -8, 8);
  await expect.poll(() => dial(page)).toBe('<u8g2gl_arc name="dial" x="64" y="32" radius="8" end_angle="90" />');
  await dragBy(page, await devicePoint(page, 72, 32), -16, 0);
  await expect.poll(() => dial(page)).toBe('<u8g2gl_arc name="dial" x="64" y="32" radius="8" end_angle="90" start_angle="180" />');
});
