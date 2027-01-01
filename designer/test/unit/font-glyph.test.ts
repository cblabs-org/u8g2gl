/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/font-glyph.test.ts
 * Purpose: A font's character read as a picture is the one U8G2 has: of a real
 *          icon font's 8-bit characters, of a Unicode one's, and nothing for a
 *          character or a table that is not there.
 */

import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { BuiltinFontSource } from '../../../cli/src/node/design/builtin-fonts';
import { fontGlyph } from '../../src/fonts/font-glyph';
import { fontEncodings } from '../../src/fonts/font-view-model';

const source = new BuiltinFontSource(fileURLToPath(new URL('../../..', import.meta.url)));

/** A picture as rows of text. */
function rows(font: string, code: number): string[] | undefined {
  const picture = fontGlyph(source.lookup(font) ?? new Uint8Array(), code);
  if (picture === undefined) return undefined;
  const stride = Math.ceil(picture.width / 8);
  return Array.from({ length: picture.height }, (_, y) =>
    Array.from({ length: picture.width }, (_, x) => ((((picture.bytes[y * stride + (x >> 3)] ?? 0) >> (x & 7)) & 1) === 1 ? '#' : '.')).join(''),
  );
}

test('the house of an icon font, row by row', () => {
  expect(rows('u8g2_font_open_iconic_embedded_1x_t', 68)).toEqual(['..##..', '.####.', '######', '######', '######', '##..##', '##..##']);
});

test('every character of a font has a picture within its box, a Unicode one too', () => {
  for (const font of ['u8g2_font_open_iconic_all_2x_t', 'u8g2_font_unifont_t_symbols']) {
    const bytes = source.lookup(font) ?? new Uint8Array();
    const codes = fontEncodings(bytes);
    expect(codes.some((code) => code > 255), font).toBe(true);
    for (const code of codes) expect(fontGlyph(bytes, code), `${font} ${code}`).toBeDefined();
  }
});

test('nothing for a character the font does not have, or no font', () => {
  expect(rows('u8g2_font_open_iconic_embedded_1x_t', 200)).toBeUndefined();
  expect(rows('u8g2_font_open_iconic_embedded_1x_t', 5000)).toBeUndefined();
  expect(fontGlyph(new Uint8Array(), 65)).toBeUndefined();
});
