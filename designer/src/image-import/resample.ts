/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/resample.ts
 * Purpose: The first half of an import: the chosen part of a picture, in grey,
 *          at the finished size. The browser's own scaling differs between
 *          engines, so this does it in code, and the same pixels give the same
 *          image everywhere.
 * Description: Transparency is composited on white and grey is Rec. 601 with the
 *              rounding of `png-to-xbm.ts`, so an unscaled picture has the same
 *              grey values as a `<convert>`. Shrinking averages the source area
 *              each result pixel covers, part pixels weighted by how much of
 *              them it covers; enlarging repeats the nearest pixel. All sums are
 *              of integers, with one rounding at the end. Pure: no DOM.
 *
 * Exports:
 * - RgbaPicture: Decoded pixels, as a browser's `ImageData` holds them
 * - GreyPicture: Grey and alpha at the finished size
 * - greyOf():    One pixel's grey value
 * - cropFits():  Whether a crop lies inside a picture
 * - resample():  Crop, grey and resize
 */

import type { CropRect } from './import-settings';

/** A decoded picture: four bytes a pixel, R, G, B, A, rows from the top. */
export interface RgbaPicture {
  /** Pixels across. */
  readonly width: number;
  /** Pixels down. */
  readonly height: number;
  /** `width * height * 4` bytes, not premultiplied. */
  readonly rgba: Uint8Array | Uint8ClampedArray;
}

/** A picture in grey, one byte a pixel in each array. */
export interface GreyPicture {
  /** Pixels across. */
  readonly width: number;
  /** Pixels down. */
  readonly height: number;
  /** 0 black to 255 white, transparency already composited on white. */
  readonly grey: Uint8Array;
  /** 0 transparent to 255 opaque, averaged as the grey values were. */
  readonly alpha: Uint8Array;
}

/**
 * How one axis maps: result pixel `i` takes source pixels `first[i]` onwards
 * with the weights from `offset[i]` to `offset[i + 1]`.
 */
interface AxisSpans {
  /** Each result pixel's first source pixel. */
  readonly first: Int32Array;
  /** Where each result pixel's weights start; one entry over. */
  readonly offset: Int32Array;
  /** All the weights, run together. */
  readonly weights: Float64Array;
  /** What one result pixel's weights add to. */
  readonly total: number;
}

/**
 * @brief One pixel composited on white, as grey.
 *
 * @param rgba   The pixels.
 * @param offset Index of the pixel's red byte.
 * @return Rec. 601 luminance, 0..255.
 */
export function greyOf(rgba: RgbaPicture['rgba'], offset: number): number {
  const a = rgba[offset + 3] as number;
  const white = 255 * (255 - a) + 127;
  const r = (((rgba[offset] as number) * a + white) / 255) | 0;
  const g = (((rgba[offset + 1] as number) * a + white) / 255) | 0;
  const b = (((rgba[offset + 2] as number) * a + white) / 255) | 0;
  return ((299 * r + 587 * g + 114 * b + 500) / 1000) | 0;
}

/**
 * @brief Whether a crop is a non-empty rectangle of whole pixels inside a picture.
 *
 * @param crop   The rectangle.
 * @param width  The picture's width.
 * @param height The picture's height.
 * @return True when `resample()` can use it.
 */
export function cropFits(crop: CropRect, width: number, height: number): boolean {
  return (
    [crop.x, crop.y, crop.width, crop.height].every(Number.isInteger) &&
    crop.x >= 0 &&
    crop.y >= 0 &&
    crop.width >= 1 &&
    crop.height >= 1 &&
    crop.x + crop.width <= width &&
    crop.y + crop.height <= height
  );
}

// spansOf
// The weights along one axis. Measured in `1 / to` of a source pixel, source
// pixel j covers [j*to, (j+1)*to) and result pixel i covers [i*from, (i+1)*from),
// so every overlap is a whole number.
//   from — source pixels
//   to   — result pixels
function spansOf(from: number, to: number): AxisSpans {
  const first = new Int32Array(to);
  const offset = new Int32Array(to + 1);
  const enlarging = to > from;
  // A shrinking result pixel covers whole source pixels plus at most two parts.
  const weights = new Float64Array(enlarging ? to : from + to);
  let used = 0;
  for (let i = 0; i < to; i += 1) {
    if (enlarging) {
      // The source pixel under this result pixel's centre.
      first[i] = Math.floor(((2 * i + 1) * from) / (2 * to));
      weights[used] = 1;
      used += 1;
    } else {
      const start = i * from;
      const end = start + from;
      first[i] = Math.floor(start / to);
      for (let j = first[i] as number; j * to < end; j += 1) {
        weights[used] = Math.min(end, (j + 1) * to) - Math.max(start, j * to);
        used += 1;
      }
    }
    offset[i + 1] = used;
  }
  return { first, offset, weights, total: enlarging ? 1 : from };
}

/**
 * @brief Crops a picture, turns it grey and resizes it.
 *
 * @param picture The source pixels.
 * @param crop    The part to use; must satisfy `cropFits()`.
 * @param width   The result's width, a whole number of at least 1.
 * @param height  The result's height, likewise.
 * @return Grey and alpha at that size.
 * @throws RangeError when the crop or size is impossible, which is the caller's
 *         defect rather than the picture's.
 */
export function resample(picture: RgbaPicture, crop: CropRect, width: number, height: number): GreyPicture {
  if (!cropFits(crop, picture.width, picture.height)) {
    throw new RangeError('the crop is not inside the picture');
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError(`${width}x${height} is not a size`);
  }

  const across = spansOf(crop.width, width);
  const down = spansOf(crop.height, height);
  const grey = new Uint8Array(width * height);
  const alpha = new Uint8Array(width * height);
  const total = across.total * down.total;

  // --- Step 1: One source row, in grey, reduced across ---
  const sourceGrey = new Uint8Array(crop.width);
  const sourceAlpha = new Uint8Array(crop.width);
  const rowGrey = new Float64Array(width);
  const rowAlpha = new Float64Array(width);
  // Kept between calls: a row on a boundary is shared by two result rows.
  let reduced = -1;
  const reduceRow = (y: number): void => {
    if (y === reduced) {
      return;
    }
    reduced = y;
    const start = ((crop.y + y) * picture.width + crop.x) * 4;
    for (let x = 0; x < crop.width; x += 1) {
      sourceGrey[x] = greyOf(picture.rgba, start + x * 4);
      sourceAlpha[x] = picture.rgba[start + x * 4 + 3] as number;
    }
    for (let i = 0; i < width; i += 1) {
      let g = 0;
      let a = 0;
      let x = across.first[i] as number;
      for (let w = across.offset[i] as number; w < (across.offset[i + 1] as number); w += 1, x += 1) {
        const weight = across.weights[w] as number;
        g += weight * (sourceGrey[x] as number);
        a += weight * (sourceAlpha[x] as number);
      }
      rowGrey[i] = g;
      rowAlpha[i] = a;
    }
  };

  // --- Step 2: The rows each result row covers, added up and divided once ---
  const sumGrey = new Float64Array(width);
  const sumAlpha = new Float64Array(width);
  for (let j = 0; j < height; j += 1) {
    sumGrey.fill(0);
    sumAlpha.fill(0);
    let y = down.first[j] as number;
    for (let w = down.offset[j] as number; w < (down.offset[j + 1] as number); w += 1, y += 1) {
      reduceRow(y);
      const weight = down.weights[w] as number;
      for (let i = 0; i < width; i += 1) {
        sumGrey[i] = (sumGrey[i] as number) + weight * (rowGrey[i] as number);
        sumAlpha[i] = (sumAlpha[i] as number) + weight * (rowAlpha[i] as number);
      }
    }
    for (let i = 0; i < width; i += 1) {
      grey[j * width + i] = Math.floor(((sumGrey[i] as number) + total / 2) / total);
      alpha[j * width + i] = Math.floor(((sumAlpha[i] as number) + total / 2) / total);
    }
  }
  return { width, height, grey, alpha };
}
