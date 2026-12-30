/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/frame-png.ts
 * Purpose: A drawn frame as a PNG, for the View menu's Save as PNG (ui_spec
 *          §8): the same picture `u8g2gl render` makes on the command line.
 * Description: Two colours, one bit a pixel, scaled by whole numbers with no
 *              smoothing. It is written from U8G2's own buffer, never read back
 *              from the page's canvas, because a browser set to resist
 *              fingerprinting alters what a page reads back.
 *
 *              The CLI's encoder (`cli/src/node/render/png.ts`) is Node's
 *              alone; this one has the browser compress. The pixels are the
 *              same and the bytes may not be. Its `Software` text also differs
 *              on purpose: `render` replaces only pictures it made itself, so
 *              one saved from here into its folder is safe.
 *
 * Exports:
 * - DrawnFrame:  A drawn frame: U8G2's buffer and its size in pixels
 * - framePng():  A frame as a PNG
 */

import { blitFrame, LIT, UNLIT } from '@u8g2gl/core/canvas/framebuffer.js';
import { crc32 } from '../static/zip-writer';

/** A drawn frame: U8G2's buffer and its size in pixels. */
export interface DrawnFrame {
  readonly buffer: Uint8Array;
  readonly width: number;
  readonly height: number;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Who made the file, by the keyword PNG has for it. */
const SOFTWARE = 'Software\0u8g2gl design';

/**
 * @brief A frame as a PNG in the canvas's two colours.
 *
 * @param frame The drawn frame.
 * @param scale How many image pixels each display pixel is, across and down.
 */
export async function framePng(frame: DrawnFrame, scale: number): Promise<Uint8Array> {
  // --- Step 1: The canvas's own pixels ---
  const { width, height } = frame;
  const pixels = new Uint32Array(width * height);
  blitFrame(frame.buffer, width, height, pixels);

  // --- Step 2: Each display row, one bit an image pixel, repeated `scale` times ---
  // A PNG row starts with its filter byte, 0 for none.
  const stride = 1 + Math.ceil((width * scale) / 8);
  const rows = new Uint8Array(stride * height * scale);
  for (let y = 0; y < height; y++) {
    const start = y * scale * stride;
    for (let x = 0; x < width * scale; x++) {
      if (pixels[y * width + Math.floor(x / scale)] !== LIT) continue;
      const at = start + 1 + (x >> 3);
      rows[at] = (rows[at] ?? 0) | (0x80 >> (x & 7));
    }
    for (let copy = 1; copy < scale; copy++) rows.copyWithin(start + copy * stride, start, start + stride);
  }

  // --- Step 3: The file: 1 bit, palette colour, no interlacing ---
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width * scale);
  view.setUint32(4, height * scale);
  header.set([1, 3, 0, 0, 0], 8);
  return joined([
    Uint8Array.from(SIGNATURE),
    chunk('IHDR', header),
    chunk('tEXt', latin1(SOFTWARE)),
    chunk('PLTE', Uint8Array.from([...rgb(UNLIT), ...rgb(LIT)])),
    chunk('IDAT', await deflated(rows)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

// deflated
// Bytes compressed as PNG wants them, which the web platform calls `deflate`.
async function deflated(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// chunk
// One PNG chunk: its length, type, data and CRC.
//   type — four letters
//   data — its contents
function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = joined([latin1(type), data]);
  const out = new Uint8Array(body.length + 8);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(body, 4);
  view.setUint32(out.length - 4, crc32(body));
  return out;
}

// joined
// Byte arrays end to end.
function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// latin1
// A text's characters as bytes; only ASCII is ever given.
function latin1(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

// rgb
// The red, green and blue of a canvas colour, which is an ABGR word.
function rgb(word: number): readonly number[] {
  return [word & 0xff, (word >> 8) & 0xff, (word >> 16) & 0xff];
}
