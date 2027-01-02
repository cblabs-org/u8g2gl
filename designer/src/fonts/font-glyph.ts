/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/fonts/font-glyph.ts
 * Purpose: One character of a U8G2 font as a picture, so an icon can be chosen
 *          from a font by looking at it.
 * Description: Reads the font table as U8G2 draws from it (u8g2_font.c,
 *              `u8g2_font_decode_glyph`): runs of unlit then lit pixels, row by
 *              row. The picture is the glyph's own box, without the space round
 *              it, in the form an XBM image has. Only for showing one in a
 *              panel: the canvas draws with the runtime.
 *
 * Exports:
 * - GlyphPicture: A glyph's size and its pixels
 * - fontGlyph():  Read one
 */

/** A glyph's box and its pixels: rows of ceil(width / 8) bytes, the lowest bit leftmost, as an XBM's. */
export interface GlyphPicture {
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
}

/** Bytes of a U8G2 font table's header. */
const HEADER_BYTES = 23;

// glyphStart
// Where a code's glyph data starts in a font table, after its code and its
// length, or undefined when the font does not have it.
//   font — the table
//   code — the character's code
function glyphStart(font: Uint8Array, code: number): number | undefined {
  const at = (index: number): number => font[index] ?? 0;
  const word = (index: number): number => (at(index) << 8) | at(index + 1);
  if (code <= 255) {
    for (let glyph = HEADER_BYTES; glyph + 2 <= font.length && at(glyph + 1) !== 0; glyph += at(glyph + 1)) {
      if (at(glyph) === code) return glyph + 2;
    }
    return undefined;
  }
  let table = HEADER_BYTES + word(21);
  let glyph = table;
  for (let last = false; !last && table + 4 <= font.length; table += 4) {
    glyph += word(table);
    last = word(table + 2) === 0xffff;
  }
  for (; glyph + 3 <= font.length && word(glyph) !== 0 && at(glyph + 2) !== 0; glyph += at(glyph + 2)) {
    if (word(glyph) === code) return glyph + 3;
  }
  return undefined;
}

/**
 * @brief One character of a U8G2 font.
 *
 * @param font The table's bytes.
 * @param code The character's code.
 * @return Its picture, of no size for a space; undefined when the font does not
 *         have it, or the table ends before its pixels do.
 */
export function fontGlyph(font: Uint8Array, code: number): GlyphPicture | undefined {
  const start = font.length < HEADER_BYTES ? undefined : glyphStart(font, code);
  if (start === undefined) return undefined;

  // --- Step 1: The glyph's size; its place and its advance are passed over ---
  let bit = start * 8;
  const read = (bits: number): number => {
    let value = 0;
    for (let i = 0; i < bits; i++, bit++) value |= (((font[bit >> 3] ?? 0) >> (bit & 7)) & 1) << i;
    return value;
  };
  const [zeroBits, oneBits, widthBits, heightBits, ...placeBits] = [...font.subarray(2, 9)];
  const width = read(widthBits ?? 0);
  const height = read(heightBits ?? 0);
  for (const bits of placeBits) read(bits);
  const stride = Math.ceil(width / 8);
  const bytes = new Uint8Array(stride * height);

  // --- Step 2: Runs of unlit and lit pixels, each pair repeated while a set bit follows ---
  for (let pixel = 0; pixel < width * height; ) {
    const unlit = read(zeroBits ?? 0);
    const lit = read(oneBits ?? 0);
    if (bit >= font.length * 8 || unlit + lit === 0) return undefined;
    do {
      pixel += unlit;
      for (const end = Math.min(pixel + lit, width * height); pixel < end; pixel++) {
        const index = Math.floor(pixel / width) * stride + ((pixel % width) >> 3);
        bytes[index] = (bytes[index] ?? 0) | (1 << (pixel % width & 7));
      }
    } while (read(1) === 1 && bit < font.length * 8);
  }
  return { width, height, bytes };
}
