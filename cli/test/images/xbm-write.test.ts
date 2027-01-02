/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/images/xbm-write.test.ts
 * Purpose: `writeXbm()`: the exact text, and that `parseXbm()` reads it back as
 *          the same image.
 */

import { describe, expect, it } from 'vitest';
import { parseXbm, writeXbm } from '../../src/core/images/index.js';

describe('writeXbm', () => {
  it('writes the defines and the array in lower-case hex, 12 to a line, ending in a newline', () => {
    // 13 rows of one byte: one full line and one byte over.
    const bytes = [0, 1, 2, 15, 16, 127, 128, 171, 205, 239, 254, 255, 10];
    expect(writeXbm('logo', { width: 8, height: 13, bytes })).toBe(
      [
        '#define logo_width 8',
        '#define logo_height 13',
        'static const unsigned char logo_bits[] = {',
        '  0x00, 0x01, 0x02, 0x0f, 0x10, 0x7f, 0x80, 0xab, 0xcd, 0xef, 0xfe, 0xff,',
        '  0x0a',
        '};',
        '',
      ].join('\n'),
    );
  });

  it.each([
    [1, 1],
    [8, 2],
    [9, 3],
    [17, 5],
    [128, 64],
  ])('reads back unchanged at %ix%i', (width, height) => {
    const image = {
      width,
      height,
      bytes: Array.from({ length: Math.ceil(width / 8) * height }, (_, i) => (i * 37 + 5) % 256),
    };
    expect(parseXbm(writeXbm('a', image))).toEqual(image);
  });

  it('makes a C identifier of any name', () => {
    const text = writeXbm('2 my-logo', { width: 1, height: 1, bytes: [1] });
    expect(text).toContain('#define _2_my_logo_width 1\n');
    expect(parseXbm(text)).toEqual({ width: 1, height: 1, bytes: [1] });
  });
});
