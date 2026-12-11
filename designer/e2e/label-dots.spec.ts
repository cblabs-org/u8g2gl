/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/label-dots.spec.ts
 * Purpose: A centred label whose text overflows under `long_mode="dots"`
 *          shows its start on the canvas (design_spec §6.3). `dots` draws the
 *          longest prefix of whole glyphs that fits with "..." and aligns that
 *          shortened text, so centring it moves it right inside the box and
 *          loses nothing off the left. The preview is the runtime ([D-9]), so
 *          this is the runtime's ellipsis seen where the author looks.
 * Description: The departures project plus one screen holding two labels of
 *              the same size, font and overflowing text under `dots`, one
 *              left-aligned and one centred, frozen, with no toolchain so the
 *              framework Wasm draws them. Every pixel of each label's box is
 *              read: the centred label's pixels are the left label's moved
 *              right by a whole number of pixels, none of them lost, so its
 *              first glyph is drawn whole inside the box.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { frameInfo, nextFrames, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_dots.xml';
const TEXT_TO_SHORTEN = 'Calling at Reading, Didcot Parkway and Oxford';
/** The two labels' boxes, in device pixels: same size, one above the other. */
const LEFT = { x: 10, y: 4, width: 90, height: 13 };
const CENTRED = { x: 10, y: 24, width: 90, height: 13 };
const label = (name: string, box: typeof LEFT, align: string): string =>
  `        <u8g2gl_label name="${name}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" ` +
  `font="u8g2_font_helvR08_tr" align="${align}" long_mode="dots" text="${TEXT_TO_SHORTEN}" />`;
const TEXT = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<screen name="dots">',
  '    <view>',
  label('left_label', LEFT, 'left'),
  label('centred_label', CENTRED, 'center'),
  '    </view>',
  '</screen>',
  '',
].join('\n');

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// litRows
// Each row of a device rectangle on the frame canvas, as a string with '#'
// for a pixel whose colour differs from the canvas's top-left corner (which no
// element covers) and '.' for one that does not.
async function litRows(page: Page, box: typeof LEFT): Promise<string[]> {
  return page.evaluate((box) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.canvas-frame canvas.frame')!;
    const context = canvas.getContext('2d')!;
    const corner = context.getImageData(0, 0, 1, 1).data;
    const data = context.getImageData(box.x, box.y, box.width, box.height).data;
    const rows: string[] = [];
    for (let y = 0; y < box.height; y++) {
      let row = '';
      for (let x = 0; x < box.width; x++) {
        const at = (y * box.width + x) * 4;
        row += data[at] !== corner[0] || data[at + 1] !== corner[1] || data[at + 2] !== corner[2] ? '#' : '.';
      }
      rows.push(row);
    }
    return rows;
  }, box);
}

// shiftedRight
// The rows moved right by `shift` pixels, the vacated columns unlit and the
// columns pushed past the right edge dropped.
function shiftedRight(rows: readonly string[], shift: number): string[] {
  return rows.map((row) => ('.'.repeat(shift) + row).slice(0, row.length));
}

const litCount = (rows: readonly string[]): number => rows.join('').split('#').length - 1;

test('a centred label that overflows under dots shows its start: the left-aligned text, moved right, nothing lost', async ({ page }) => {
  session = await startDesign({ files: { [SCREEN]: TEXT }, toolchain: false });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  const freeze = page.getByRole('button', { name: /live|frozen/ });
  if ((await freeze.getAttribute('aria-pressed')) !== 'true') await freeze.click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await nextFrames(page, 2);
  await expect.poll(async () => (await frameInfo(page)).lit).toBeGreaterThan(0);

  // --- The left label draws its text from the box's left edge ---
  const left = await litRows(page, LEFT);
  const lit = litCount(left);
  expect(lit, 'the left label draws').toBeGreaterThan(0);
  const firstLitColumn = Math.min(...left.map((row) => (row.includes('#') ? row.indexOf('#') : LEFT.width)));
  expect(firstLitColumn, 'the first glyph starts at the box').toBeLessThan(3);

  // --- The centred label is the same pixels moved right, none lost ---
  const centred = await litRows(page, CENTRED);
  expect(litCount(centred), 'the centred label draws every pixel the left one does').toBe(lit);
  const shifts = Array.from({ length: LEFT.width }, (_, shift) => shift).filter(
    (shift) => shiftedRight(left, shift).join('\n') === centred.join('\n'),
  );
  expect(shifts, 'the centred label is the left one moved right by a whole number of pixels').toHaveLength(1);
});
