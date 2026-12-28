/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/framebuffer.test.ts
 * Purpose: The canvas must put each pixel where U8G2 does: tile rows of eight
 *          vertical bits, least significant at the top, each row whole tiles wide.
 * Description: Hand-built buffers, checked pixel by pixel.
 */

import { expect, test } from '@playwright/test';
import { blitFrame, countLit, LIT, UNLIT } from '@u8g2gl/core/canvas/framebuffer.js';

test('bit y & 7 of byte x + (y >> 3) * width lights pixel (x, y)', () => {
  const width = 8;
  const height = 16;
  const buffer = new Uint8Array(width * 2);
  buffer[1] = 0b0000_0001; // (1, 0)
  buffer[2] = 0b1000_0000; // (2, 7)
  buffer[width + 3] = 0b0000_0100; // (3, 10)
  const pixels = new Uint32Array(width * height);
  blitFrame(buffer, width, height, pixels);
  const lit = [...pixels.keys()].filter((i) => pixels[i] === LIT).map((i) => [i % width, Math.floor(i / width)]);
  expect(lit).toEqual([
    [1, 0],
    [2, 7],
    [3, 10],
  ]);
  expect(pixels.filter((p) => p === UNLIT).length).toBe(width * height - 3);
  expect(countLit(buffer)).toBe(3);
});

test('a width that is not a multiple of 8 reads whole-tile rows, as U8G2 lays them out', () => {
  // A widget's free frame can be any width: U8G2 still lays each tile row out
  // ceil(width / 8) * 8 bytes wide, so a 5-wide display's second row starts at byte 8.
  const width = 5;
  const height = 16;
  const buffer = new Uint8Array(8 * 2);
  buffer[4] = 0b0000_0001; // (4, 0)
  buffer[8 + 2] = 0b0000_0010; // (2, 9)
  buffer[5] = 0xff; // padding past the width: never drawn
  const pixels = new Uint32Array(width * height);
  blitFrame(buffer, width, height, pixels);
  const lit = [...pixels.keys()].filter((i) => pixels[i] === LIT).map((i) => [i % width, Math.floor(i / width)]);
  expect(lit).toEqual([
    [4, 0],
    [2, 9],
  ]);
});
