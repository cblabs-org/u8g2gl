/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/grid-and-rulers.test.ts
 * Purpose: Where the canvas's grid lines and ruler marks fall (ui_spec §8),
 *          and how they are spaced.
 * Description: Pure functions; that the lines meet the pixels as each browser
 *              draws them is checked in the browser (`e2e/grids.spec.ts`).
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { gridLines } from '../../src/canvas/canvas-grid';
import { numberEvery, rulerMarks } from '../../src/canvas/canvas-rulers';

test('the grids have a line where each pixel or tile begins, but none at the display’s edges', () => {
  expect(gridLines(8, 4, { pixels: true, tiles: false }).map((line) => line.at)).toEqual([4, 8, 12, 16, 20, 24, 28]);
  expect(gridLines(16, 4, { pixels: true, tiles: true }).filter((line) => line.tile)).toEqual([{ at: 32, tile: true }]);
  expect(gridLines(24, 1, { pixels: false, tiles: true })).toEqual([{ at: 8, tile: true }, { at: 16, tile: true }]);
  expect(gridLines(16, 8, { pixels: false, tiles: false })).toEqual([]);
});

test('ruler numbers are whole tiles apart, as close as there is room for', () => {
  expect([1, 2, 3, 4, 6, 8].map((zoom) => numberEvery(zoom, 28))).toEqual([32, 16, 16, 8, 8, 8]);
});

test('a ruler marks each tile, and each pixel once there is room, from where it starts', () => {
  expect(rulerMarks(0, 40, 2, 28)).toEqual([
    { at: 0, kind: 'number' },
    { at: 8, kind: 'tile' },
    { at: 16, kind: 'number' },
    { at: 24, kind: 'tile' },
    { at: 32, kind: 'number' },
    { at: 40, kind: 'tile' },
  ]);
  expect(rulerMarks(6.5, 10.2, 4, 28)).toEqual([
    { at: 7, kind: 'pixel' },
    { at: 8, kind: 'number' },
    { at: 9, kind: 'pixel' },
    { at: 10, kind: 'pixel' },
  ]);
});
