/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/copy-png.ts
 * Purpose: The working copy as PNG bytes, to keep in the project. Written from
 *          the pixels themselves rather than by a canvas, which would round
 *          half-transparent colours, so that reading it back gives the very
 *          same pixels in every browser. It carries no camera details.
 * Description: 8-bit RGBA, not interlaced, each row filtered against the pixel
 *              to its left, and only the IHDR, IDAT and IEND chunks. Pauses
 *              between slices so the page stays live. No DOM: runs in Node too.
 *
 * Exports:
 * - encodeCopy():  Pixels to PNG bytes
 */

import { crc32 } from '../static/zip-writer';
import type { RgbaPicture } from './resample';

/** Rows filtered, or bytes compressed, between pauses. */
const ROWS_A_SLICE = 128;
const BYTES_A_SLICE = 256 * 1024;

// pause
// Lets the page handle input and paint.
function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// chunk
// One PNG chunk: length, type, data and CRC.
//   type — four ASCII letters
//   data — its contents
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((letter) => letter.charCodeAt(0)), 4);
  out.set(data, 8);
  view.setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8)));
  return out;
}

// filtered
// The scanlines with PNG's filter 1, "Sub": each byte less the one 4 before it.
//   picture — the pixels
async function filtered({ width, height, rgba }: RgbaPicture): Promise<Uint8Array> {
  const stride = width * 4;
  const out = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    if (y % ROWS_A_SLICE === 0) await pause();
    const row = y * (stride + 1);
    out[row] = 1;
    for (let i = 0; i < stride; i += 1) {
      out[row + 1 + i] = ((rgba[y * stride + i] as number) - (i >= 4 ? (rgba[y * stride + i - 4] as number) : 0)) & 0xff;
    }
  }
  return out;
}

// deflated
// A zlib stream of the bytes, fed in slices.
//   bytes — what to compress
async function deflated(bytes: Uint8Array): Promise<Uint8Array> {
  let at = 0;
  const slices = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      await pause();
      controller.enqueue(bytes.slice(at, at + BYTES_A_SLICE) as Uint8Array<ArrayBuffer>);
      at += BYTES_A_SLICE;
      if (at >= bytes.length) controller.close();
    },
  });
  return new Uint8Array(await new Response(slices.pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

/**
 * @brief Writes pixels as a PNG that `decodePng()` reads back unchanged.
 *
 * @param picture At least 1 by 1.
 * @return The file's bytes.
 */
export async function encodeCopy(picture: RgbaPicture): Promise<Uint8Array> {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, picture.width);
  view.setUint32(4, picture.height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', await deflated(await filtered(picture))),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
