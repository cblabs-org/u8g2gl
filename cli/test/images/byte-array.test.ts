/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/images/byte-array.test.ts
 * Purpose: `findByteArrays()` on the ways C bitmaps are written, and
 *          `arrayToXbm()` in each layout, with pixels worked out by hand.
 */

import { describe, expect, it } from 'vitest';
import { arrayToXbm, findByteArrays } from '../../src/core/images/index.js';

describe('findByteArrays', () => {
  it('reads hexadecimal, binary, octal and decimal, with suffixes and a trailing comma', () => {
    const [array] = findByteArrays('const uint8_t a[] = { 0x1F, 0b101, 0B1\'0000, 017, 200, 0, 7u, };');
    expect(array).toEqual({ name: 'a', bytes: [31, 5, 16, 15, 200, 0, 7] });
  });

  it('reads past PROGMEM, attributes and comments', () => {
    const text = `
      /* a { 9, 9 } in a comment */
      static const unsigned char PROGMEM one[] = { 1, // 2, }
        3 /* 4, */ };
      const uint8_t two[] U8X8_PROGMEM = { 5 };
      const uint8_t __attribute__((aligned(4))) three[2] = { 6, 7 };
      [[maybe_unused]] static uint8_t four [] PROGMEM = { 8 };
      const char *note = "{ 1, 2 }";
    `;
    expect(findByteArrays(text)).toEqual([
      { name: 'one', bytes: [1, 3] },
      { name: 'two', bytes: [5] },
      { name: 'three', bytes: [6, 7] },
      { name: 'four', bytes: [8] },
    ]);
  });

  it('gives every array in order, and leaves out a list of names and code', () => {
    const text = `
      const unsigned char a[] = { 1 };
      const unsigned char b[] = { 2 };
      const unsigned char* all[2] = { a, b };
      void f() { int x = 3; static const uint8_t c[] = { 4 }; }
    `;
    expect(findByteArrays(text).map((array) => [array.name, array.bytes])).toEqual([
      ['a', [1]],
      ['b', [2]],
      ['c', [4]],
    ]);
  });

  it('reads on after a preprocessor line that only names a comment opener', () => {
    const array = '\nuint8_t a[] = { 1 };';
    for (const line of ['#define X 1 // matches img/*', '#include "x/*.h"', '#include <x/*.h>', '#define Q "/*"', '#define Y 2 /* closed */ // and /*']) {
      expect(findByteArrays(line + array), line).toEqual([{ name: 'a', bytes: [1] }]);
    }
  });

  it('does not read a comment that a #define line opens as code', () => {
    expect(findByteArrays('#define A 1 /* see\n { 9 } */\nuint8_t a[] = { 1 };')).toEqual([{ name: 'a', bytes: [1] }]);
  });

  it('gives each inner list of a two-dimensional array', () => {
    expect(findByteArrays('const uint8_t f[2][2] = { { 1, 2 }, { 3, 4 } };')).toEqual([
      { name: 'f', bytes: [1, 2] },
      { name: 'f', bytes: [3, 4] },
    ]);
  });

  it('reads a bare list, with no name', () => {
    expect(findByteArrays('{0xff, 0x00}')).toEqual([{ bytes: [255, 0] }]);
  });

  it('takes a size from a #define pair for the name', () => {
    const [xbm] = findByteArrays('#define logo_width 16\n#define logo_height 1 // one row\nstatic char logo_bits[] = {1,2};');
    expect(xbm?.size).toEqual({ width: 16, height: 1 });
    const [upper] = findByteArrays('#define LOGO_WIDTH 8\n#define LOGO_HEIGHT 2\nuint8_t logo_bmp[] = {1,2};');
    expect(upper?.size).toEqual({ width: 8, height: 2 });
  });

  it("takes a size from image2cpp's comment, for that array only", () => {
    const text = `
      // 'logo', 128x64px
      const unsigned char epd_bitmap_logo [] PROGMEM = { 1 };
      const unsigned char other [] PROGMEM = { 2 };
    `;
    expect(findByteArrays(text).map((array) => array.size)).toEqual([{ width: 128, height: 64 }, undefined]);
  });

  it('takes a size from the end of the name', () => {
    expect(findByteArrays('uint8_t arrow_16x12[] = {1};')[0]?.size).toEqual({ width: 16, height: 12 });
  });

  it.each([
    ['const uint16_t w[] = { 1, 2 };'],
    ['const unsigned int w[] = { 1, 2 };'],
    ['const uint8_t w[] = { 1, 256 };'],
    ['const uint8_t w[] = { -1 };'],
    ['const uint8_t w[] = { 08 };'],
  ])('gives a reason and no bytes for %s', (text) => {
    const [array] = findByteArrays(text);
    expect(array?.name).toBe('w');
    expect(array?.bytes).toEqual([]);
    expect(array?.reason).toBeTruthy();
  });

  it('refuses text over 4 MB with a reason', () => {
    const [only] = findByteArrays(`{1}${' '.repeat(4 * 1024 * 1024)}`);
    expect(only?.reason).toContain('4 MB');
    expect(only?.bytes).toEqual([]);
  });

  it.each([
    ['open braces', '{'.repeat(1_000_000)],
    ['spaces after a comment quote', `// '${' '.repeat(1_000_000)}`],
    ['a suffix run', `{1${'u'.repeat(1_000_000)}x}`],
    ['underscores and digits in a name', `uint8_t ${'_1x'.repeat(200_000)}y[] = {1};`],
    ['a huge name over many lists', `uint8_t ${'a'.repeat(1_000_000)}[] = {${'{1},'.repeat(200_000)}};`],
    ['quotes', '"\\'.repeat(500_000)],
    ['brackets', `${'[['.repeat(500_000)}{1}`],
  ])('stays fast on hostile input: %s', (_name, text) => {
    const start = performance.now();
    findByteArrays(text);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});

describe('arrayToXbm', () => {
  // A 9x2 picture: row 0 has pixels 0 and 8, row 1 has pixel 1.
  const expected = [0x01, 0x01, 0x02, 0x00];

  it('reads XBM rows', () => {
    expect(arrayToXbm([0x01, 0x01, 0x02, 0x00], 9, 2, 'row-lsb')).toEqual({ width: 9, height: 2, bytes: expected, extraBytes: 0 });
  });

  it('reads rows with the leftmost pixel in the high bit', () => {
    expect(arrayToXbm([0x80, 0x80, 0x40, 0x00], 9, 2, 'row-msb')).toEqual({ width: 9, height: 2, bytes: expected, extraBytes: 0 });
  });

  it('reads pages of columns, lowest bit at the top', () => {
    // One page of nine columns.
    expect(arrayToXbm([1, 2, 0, 0, 0, 0, 0, 0, 1], 9, 2, 'column-lsb')).toEqual({
      width: 9,
      height: 2,
      bytes: expected,
      extraBytes: 0,
    });
  });

  it('continues onto a second page', () => {
    const result = arrayToXbm([0x80, 0x00, 0x00, 0x01], 2, 9, 'column-lsb');
    // Column 0, row 7; column 1, row 8.
    expect(result).toMatchObject({ bytes: [0, 0, 0, 0, 0, 0, 0, 1, 2] });
  });

  it('clears the unused bits of a row', () => {
    expect(arrayToXbm([0xff], 3, 1, 'row-lsb')).toMatchObject({ bytes: [0x07] });
  });

  it('names both counts when there are too few bytes', () => {
    expect(arrayToXbm([1, 2, 3], 16, 16, 'row-lsb')).toEqual({ reason: '16x16 needs 32 bytes, but the array holds 3' });
  });

  it('says how many bytes it ignored', () => {
    expect(arrayToXbm([1, 2, 3], 8, 1, 'row-lsb')).toMatchObject({ bytes: [1], extraBytes: 2 });
  });

  it.each([
    [0, 1],
    [1, 0],
    [1.5, 1],
    [100_000, 100_000],
    [Number.NaN, 1],
  ])('refuses the size %d x %d', (width, height) => {
    expect(arrayToXbm([1], width, height, 'row-lsb')).toHaveProperty('reason');
  });
});
