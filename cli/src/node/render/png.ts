/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/png.ts
 * Purpose: Turns a drawn frame into a PNG, and recognises a PNG `u8g2gl render`
 *          made, which is the only kind of file it may replace.
 * Description: Two colours, one bit a pixel, scaled by whole numbers with no
 *              smoothing. The pixels and the two colours are the designer's
 *              canvas's own (`core/canvas/framebuffer.ts`). A `tEXt` chunk
 *              straight after the header names the program, and nothing in the
 *              file depends on when it was made, so the same frame is always
 *              the same bytes. Written with `node:zlib` alone.
 *
 * Exports:
 * - Frame:            A drawn frame: U8G2's buffer and its size in pixels
 * - encodePng():      A frame as a PNG
 * - isRenderedPng():  Whether a file is one encodePng() made
 */

import { crc32, deflateSync } from 'node:zlib';
import { blitFrame, LIT, UNLIT } from '../../core/canvas/framebuffer.js';

/** A drawn frame: U8G2's buffer and its size in pixels. */
export interface Frame {
  readonly buffer: Uint8Array;
  readonly width: number;
  readonly height: number;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** A chunk around its data: length, type and CRC. */
const CHUNK_OVERHEAD = 12;
/** IHDR's data. */
const HEADER_SIZE = 13;
/** Deflate's best compression; fixed, so a default that changes cannot change the bytes. */
const COMPRESSION_LEVEL = 9;
/** Says who made the file, by the keyword PNG has for it. */
const MARK = chunk('tEXt', Buffer.from('Software\0u8g2gl render', 'latin1'));

/**
 * @brief A frame as a PNG in the designer's two colours.
 *
 * @param frame The drawn frame.
 * @param scale How many image pixels each display pixel is, across and down.
 */
export function encodePng(frame: Frame, scale: number): Buffer {
  // --- Step 1: The canvas's own pixels ---
  const { width, height } = frame;
  const pixels = new Uint32Array(width * height);
  blitFrame(frame.buffer, width, height, pixels);

  // --- Step 2: Each display row, one bit an image pixel, repeated `scale` times ---
  // A PNG row starts with its filter byte, 0 for none.
  const stride = 1 + Math.ceil((width * scale) / 8);
  const rows = Buffer.alloc(stride * height * scale);
  for (let y = 0; y < height; y++) {
    const start = y * scale * stride;
    for (let x = 0; x < width * scale; x++) {
      if (pixels[y * width + Math.floor(x / scale)] === LIT) {
        const at = start + 1 + (x >> 3);
        rows[at] = (rows[at] ?? 0) | (0x80 >> (x & 7));
      }
    }
    for (let copy = 1; copy < scale; copy++) rows.copyWithin(start + copy * stride, start, start + stride);
  }

  // --- Step 3: The file: 1 bit, palette colour, no interlacing ---
  const header = Buffer.alloc(HEADER_SIZE);
  header.writeUInt32BE(width * scale, 0);
  header.writeUInt32BE(height * scale, 4);
  header.set([1, 3, 0, 0, 0], 8);
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    MARK,
    chunk('PLTE', Buffer.from([...rgb(UNLIT), ...rgb(LIT)])),
    chunk('IDAT', deflateSync(rows, { level: COMPRESSION_LEVEL })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** @brief Whether a file's bytes are a PNG {@link encodePng} made. */
export function isRenderedPng(bytes: Uint8Array): boolean {
  const at = SIGNATURE.length + CHUNK_OVERHEAD + HEADER_SIZE;
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return file.subarray(0, SIGNATURE.length).equals(SIGNATURE) && file.subarray(at, at + MARK.length).equals(MARK);
}

// chunk
// One PNG chunk: its length, type, data and CRC.
//   type — four letters
//   data — its contents
function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(data.length + CHUNK_OVERHEAD);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), out.length - 4);
  return out;
}

// rgb
// The red, green and blue of a canvas colour, which is an ABGR word.
function rgb(word: number): readonly number[] {
  return [word & 0xff, (word >> 8) & 0xff, (word >> 16) & 0xff];
}
