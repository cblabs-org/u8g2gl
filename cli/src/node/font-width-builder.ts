/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/font-width-builder.ts
 * Purpose: How wide each built-in font's characters are, measured from U8G2's
 *          own font data, so an author can ask for a fixed-width font. The
 *          names cannot answer that: of the 870 fixed-width fonts, 468,
 *          `u8g2_font_5x7_tf` among them, are not named `m` or `8`.
 * Description: A character's width is what U8G2 moves the pen by after
 *              drawing it (`u8g2_GetGlyphWidth()`), a signed bit field in the
 *              glyph's own data. Every character in the table is read: the
 *              8-bit ones, then the Unicode ones its jump table leads to. A
 *              font is fixed-width when its narrowest and widest are equal, so
 *              one whose letters match but whose symbols are double width is
 *              not.
 *
 * Exports:
 * - glyphWidths():      Every character's code and width, from a font's bytes
 * - parseFontWidths():  Each font's narrowest and widest character
 * - fontWidthsJson():   The table as its data file holds it
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseU8g2Fonts } from './design/builtin-fonts.js';

/** Bytes of a font's header, before its first glyph (u8g2_font.c, `U8G2_FONT_DATA_STRUCT_SIZE`). */
const HEADER_SIZE = 23;

/**
 * @brief Every character's code and width, in the table's order.
 * @param font The font's bytes, as U8G2 holds them.
 */
export function glyphWidths(font: Uint8Array): readonly { readonly code: number; readonly width: number }[] {
  const at = (index: number): number => font[index] ?? 0;
  const word = (index: number): number => (at(index) << 8) | at(index + 1);
  const deltaBits = at(8);
  // Before the width come the box's width, height, x and y (header bytes 4 to 7).
  const skipped = at(4) + at(5) + at(6) + at(7);

  // widthAt
  // The width in the glyph whose bits start at a byte: least significant bit
  // first, and stored with half the field's range added (`get_signed_bits`).
  const widthAt = (start: number): number => {
    let value = 0;
    for (let i = 0; i < deltaBits; i++) {
      const bit = start * 8 + skipped + i;
      value |= ((at(bit >> 3) >> (bit & 7)) & 1) << i;
    }
    return value - (1 << (deltaBits - 1));
  };

  // --- Step 1: The 8-bit characters: code, bytes to the next, bits ---
  const glyphs: { code: number; width: number }[] = [];
  for (let glyph = HEADER_SIZE; at(glyph + 1) !== 0; glyph += at(glyph + 1)) glyphs.push({ code: at(glyph), width: widthAt(glyph + 2) });

  // --- Step 2: The Unicode jump table, whose offsets add up to its first character ---
  let table = HEADER_SIZE + word(21);
  let unicode = table;
  for (let last = false; !last && table < font.length; table += 4) {
    // Only the first block's offset is needed: the blocks follow one another.
    if (unicode === table) unicode += word(table);
    last = word(table + 2) === 0xffff;
  }

  // --- Step 3: The Unicode characters: a two-byte code, bytes to the next, bits ---
  for (; unicode + 3 <= font.length && word(unicode) !== 0 && at(unicode + 2) !== 0; unicode += at(unicode + 2)) {
    glyphs.push({ code: word(unicode), width: widthAt(unicode + 3) });
  }
  return glyphs;
}

/**
 * @brief Each font's narrowest and widest character, in pixels.
 *
 * @param clibDir The directory holding U8G2's C sources (`resolveU8g2Layout().clibDir`).
 * @param fonts   The font symbols, as `parseFontSymbols` lists them.
 * @return `{ name: [narrowest, widest] }`, keys in the order of `fonts`.
 * @throws Error if a font has no definition or no characters: a build-script
 *         precondition, not a user diagnostic.
 */
export function parseFontWidths(clibDir: string, fonts: readonly string[]): Record<string, readonly [number, number]> {
  const data = parseU8g2Fonts(readFileSync(join(clibDir, 'u8g2_fonts.c'))).fonts;
  const widths: Record<string, readonly [number, number]> = {};
  for (const font of fonts) {
    const bytes = data.get(font);
    if (bytes === undefined) throw new Error(`u8g2_fonts.c has no definition of ${font}.`);
    const each = glyphWidths(bytes).map((glyph) => glyph.width);
    if (each.length === 0) throw new Error(`${font} has no characters.`);
    widths[font] = [each.reduce((a, b) => Math.min(a, b)), each.reduce((a, b) => Math.max(a, b))];
  }
  return widths;
}

/** @brief The table as its data file holds it: one font to a line. */
export function fontWidthsJson(widths: Readonly<Record<string, readonly [number, number]>>): string {
  return `{\n${Object.entries(widths)
    .map(([font, [narrowest, widest]]) => `  ${JSON.stringify(font)}: [${narrowest}, ${widest}]`)
    .join(',\n')}\n}\n`;
}
