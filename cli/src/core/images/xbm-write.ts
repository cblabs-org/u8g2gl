/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/images/xbm-write.ts
 * Purpose: Writes an `XbmImage` as the text of an `.xbm` file, the other
 *          direction of `xbm.ts`. The designer's image import needs only this
 *          to add a picture to a project: an `<xbm>` is what the CLI already
 *          checks, budgets and draws.
 * Description: Pure and deterministic, so an unchanged image gives an unchanged
 *              file and no diff in the author's repository. `parseXbm()` reads
 *              the result back as the same image.
 *
 * Exports:
 * - writeXbm(): The `.xbm` text of one image
 */

import type { XbmImage } from './xbm.js';

/** Bytes on one line of the array. */
const BYTES_PER_LINE = 12;

// identifierFor
// A C identifier from any name: `parseXbm()` and a compiler both need
// `<name>_width` to be one word.
//   name — the image's name, possibly a file's base name
function identifierFor(name: string): string {
  const word = name.replace(/\W/g, '_');
  return /^[A-Za-z_]/.test(word) ? word : `_${word}`;
}

/**
 * @brief Writes an image as standard XBM text.
 *
 * @param name  The identifiers' prefix. Characters C does not allow in an
 *              identifier become `_`.
 * @param image The image; `bytes` are written unchanged, in order.
 * @return Two `#define`s and the byte array in lower-case hex, ending in a
 *         newline. The same input always gives the same text.
 */
export function writeXbm(name: string, image: XbmImage): string {
  const id = identifierFor(name);
  const lines: string[] = [];
  for (let start = 0; start < image.bytes.length; start += BYTES_PER_LINE) {
    const row = image.bytes.slice(start, start + BYTES_PER_LINE);
    lines.push(`  ${row.map((byte) => `0x${byte.toString(16).padStart(2, '0')}`).join(', ')}`);
  }
  return [
    `#define ${id}_width ${image.width}`,
    `#define ${id}_height ${image.height}`,
    `static const unsigned char ${id}_bits[] = {`,
    lines.join(',\n'),
    '};',
    '',
  ].join('\n');
}
