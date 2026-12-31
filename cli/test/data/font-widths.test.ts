/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/data/font-widths.test.ts
 * Purpose: The committed table of built-in font widths says what U8G2's own
 *          font data says: one entry for every bundled font, in the font
 *          list's order, and the whole table equal to what the builder writes
 *          from the pinned source, so it is never stale. The glyph reader is
 *          pinned on a small table made by hand and on fonts whose widths are
 *          known.
 * Description: On 2026-12-31 every entry was compared with
 *              `u8g2_GetGlyphWidth()` compiled from the same source, and all
 *              2,039 agreed. Runs the comparison with the source only with
 *              `extern/u8g2` checked out.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fontWidthsJson, glyphWidths, parseFontWidths } from '../../src/node/font-width-builder.js';

const CLI_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const U8G2_CSRC = resolve(CLI_ROOT, '..', 'extern', 'u8g2', 'csrc');
const DATA = join(CLI_ROOT, 'src', 'data');
const fonts = JSON.parse(readFileSync(join(DATA, 'u8g2-fonts.json'), 'utf8')) as string[];
const text = readFileSync(join(DATA, 'u8g2-font-widths.json'), 'utf8');
const widths = JSON.parse(text) as Record<string, [number, number]>;

describe('glyphWidths', () => {
  it('reads the 8-bit characters, then the Unicode ones, each width past its box’s four fields', () => {
    const font = new Uint8Array(23 + 3 + 3 + 2 + 4 + 4 + 2);
    // Box fields of 1, 1, 1 and 1 bits, then a width of 4 bits stored with 8 added.
    font.set([1, 1, 1, 1, 4], 4);
    font.set([0, 8], 21); // the jump table, 8 bytes after the header
    font.set([65, 3, (5 + 8) << 4, 66, 3, (-2 + 8) << 4, 0, 0], 23);
    font.set([0, 4, 0xff, 0xff], 31); // one block, 4 bytes on, to the end
    font.set([0x20, 0xac, 4, (7 + 8) << 4, 0, 0], 35);
    expect(glyphWidths(font)).toEqual([
      { code: 65, width: 5 },
      { code: 66, width: -2 },
      { code: 0x20ac, width: 7 },
    ]);
  });
});

describe('the built-in font width table', () => {
  it('has one entry per bundled font, in the font list’s order, narrowest first', () => {
    expect(Object.keys(widths)).toEqual(fonts);
    for (const [font, [narrowest, widest]] of Object.entries(widths)) expect(narrowest, font).toBeLessThanOrEqual(widest);
  });

  it('has every font U8G2 names monospace or 8x8 as fixed-width, and those that are and do not say so', () => {
    for (const [font, [narrowest, widest]] of Object.entries(widths)) if (/_[m8][a-z]?$/.test(font)) expect(narrowest, font).toBe(widest);
    expect(widths['u8g2_font_5x7_tf']).toEqual([5, 5]);
    expect(widths['u8g2_font_4x6_tf']).toEqual([4, 4]);
    expect(widths['u8g2_font_helvR08_tr']).toEqual([2, 11]);
    expect(widths['u8g2_font_unifont_t_symbols']).toEqual([8, 16]);
  });

  it.runIf(existsSync(U8G2_CSRC))('is what the builder writes from the pinned source', () => {
    expect(text).toBe(fontWidthsJson(parseFontWidths(U8G2_CSRC, fonts)));
  });
});
