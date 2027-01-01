/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/read-picture.ts
 * Purpose: The browser's half of an import: a file's bytes to the working copy,
 *          through the browser's own decoders. Also notices a browser that
 *          alters the pixels a page reads back, as some tracking protection
 *          does, because every import would then be quietly spoiled.
 * Description: The header is read and the size refused before anything is
 *              decoded. The decoded picture is read in tiles through one small
 *              canvas, with a pause between them. A photo's EXIF turn is
 *              applied by the decoder. The bitmap is always closed.
 *
 * Exports:
 * - ReadPicture:    The working copy, and whether only one frame was used
 * - ALTERED_PIXELS: What is said when the browser changes pixels
 * - pixelsSurvive(): Whether a known pattern reads back unchanged
 * - readPicture():  A picture file to its working copy
 */

import { readHeader, sniffFormat, SNIFF_BYTES } from './picture-header';
import type { RgbaPicture } from './resample';
import { Averager, workingSize } from './working-copy';
import { MAX_PIXELS } from './import-settings';

/** A picture, read. */
export interface ReadPicture {
  /** The working copy. */
  readonly copy: RgbaPicture;
  /** True for a moving GIF, of which only the first frame is here. */
  readonly moving: boolean;
}

/** Why an import stops on such a browser. */
export const ALTERED_PIXELS =
  'Your browser is changing pictures as this page reads them, so an import would come out wrong. ' +
  'This is usually tracking protection against “canvas fingerprinting”. Turn it off for this page, or use another browser.';

/** The side of the test pattern, and the most pixels read at once. */
const PATTERN_SIDE = 64;
const TILE_PIXELS = 256 * 1024;
/** The widest tile. */
const TILE_WIDTH = 1024;

/** The types `createImageBitmap` is told, by format. */
const MIME = { png: 'image/png', jpeg: 'image/jpeg', bmp: 'image/bmp', gif: 'image/gif' } as const;

// context
// A canvas to read pixels from.
//   width, height — its size
function context(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const found = canvas.getContext('2d', { willReadFrequently: true });
  if (found === null) throw new Error('no 2d canvas');
  return found;
}

/**
 * @brief Draws a known, opaque pattern and reads it back.
 *
 * @return False when any byte differs.
 */
export function pixelsSurvive(): boolean {
  const drawing = context(PATTERN_SIDE, PATTERN_SIDE);
  const pattern = drawing.createImageData(PATTERN_SIDE, PATTERN_SIDE);
  for (let i = 0; i < pattern.data.length; i += 1) {
    pattern.data[i] = i % 4 === 3 ? 255 : (i * 37 + (i >> 8)) & 0xff;
  }
  drawing.putImageData(pattern, 0, 0);
  const back = drawing.getImageData(0, 0, PATTERN_SIDE, PATTERN_SIDE).data;
  return pattern.data.every((value, i) => back[i] === value);
}

// average
// Reads a bitmap in tiles and averages it to the working size.
//   bitmap — the decoded picture
//   wanted — false once the window has gone
async function average(bitmap: ImageBitmap, wanted: () => boolean): Promise<RgbaPicture> {
  const { width, height } = bitmap;
  const averager = new Averager(bitmap, workingSize(width, height));
  const across = Math.min(width, TILE_WIDTH);
  const down = Math.min(height, Math.max(1, Math.floor(TILE_PIXELS / across)));
  const drawing = context(across, down);
  drawing.imageSmoothingEnabled = false;
  for (let top = 0; top < height && wanted(); top += down) {
    for (let left = 0; left < width && wanted(); left += across) {
      const w = Math.min(across, width - left);
      const h = Math.min(down, height - top);
      drawing.clearRect(0, 0, across, down);
      drawing.drawImage(bitmap, left, top, w, h, 0, 0, w, h);
      averager.add(drawing.getImageData(0, 0, w, h).data, left, top, w, h);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  // Let go of the canvas's memory without waiting for collection.
  drawing.canvas.width = 0;
  return averager.finish();
}

/**
 * @brief Reads a picture file.
 *
 * @param file   The picture.
 * @param wanted Returns false once the result is no longer wanted; reading then
 *               stops early and the result is meaningless.
 * @return The working copy, or why there is none, in words for the window.
 */
export async function readPicture(file: Blob, wanted: () => boolean): Promise<ReadPicture | { readonly reason: string }> {
  // --- Step 1: A picture at all, before reading what may be a very large file ---
  const format = sniffFormat(new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer()));
  if (typeof format !== 'string') return format;
  if (!pixelsSurvive()) return { reason: ALTERED_PIXELS };

  // --- Step 2: Its size, from the header, before decoding ---
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = readHeader(bytes);
  if ('reason' in header) return header;

  // --- Step 3: Decode, then average down ---
  const damaged = { reason: 'This picture could not be read. The file may be damaged.' };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: MIME[header.format] }), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
      imageOrientation: 'from-image',
    });
  } catch {
    return damaged;
  }
  try {
    // The header is not the decoder's word.
    if (bitmap.width < 1 || bitmap.height < 1 || bitmap.width * bitmap.height > MAX_PIXELS) return damaged;
    return { copy: await average(bitmap, wanted), moving: header.moving };
  } finally {
    bitmap.close();
  }
}
