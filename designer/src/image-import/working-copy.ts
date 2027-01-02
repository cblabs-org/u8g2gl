/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/working-copy.ts
 * Purpose: The reduced copy every import works from, so that a crop means
 *          the same when the picture is adjusted again: at most 1024
 *          pixels on the long side, averaged down from the original, and the
 *          same copy whether it was just made or read back from the project.
 * Description: Each result pixel is the average of the source area it covers,
 *              weighted by opacity, so a transparent pixel's colour never
 *              bleeds into its neighbours. The source is handed in as tiles,
 *              in any order, so that a large picture is read without blocking
 *              the page. All sums are of integers. Pure: no DOM.
 *
 * Exports:
 * - COPY_SIDE:      The copy's longest side
 * - workingSize():  The copy's size for a picture's
 * - Averager:       Tiles of the original in, the copy out
 */

import type { RgbaPicture } from './resample';

/** The copy's longest side, in pixels. */
export const COPY_SIDE = 1024;

/**
 * @brief The size of a picture's working copy: never enlarged, the long side at
 *        most `COPY_SIDE`, each side at least 1.
 *
 * @param width  The original's width.
 * @param height The original's height.
 * @return The copy's width and height.
 */
export function workingSize(width: number, height: number): { readonly width: number; readonly height: number } {
  const scale = Math.min(1, COPY_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Averages an original, tile by tile, down to a smaller size. */
export class Averager {
  /** R×A, G×A, B×A and A, summed with their area weights, per result pixel. */
  private readonly sums: Float64Array;

  /**
   * @param from The original's size.
   * @param to   The result's, no larger than `from` either way.
   */
  constructor(
    private readonly from: { readonly width: number; readonly height: number },
    private readonly to: { readonly width: number; readonly height: number },
  ) {
    this.sums = new Float64Array(to.width * to.height * 4);
  }

  /**
   * @brief Adds one tile of the original; every pixel exactly once in all.
   *
   * @param rgba The tile's pixels, not premultiplied.
   * @param left The tile's place in the original.
   * @param top  Likewise.
   * @param width  The tile's width.
   * @param height The tile's height.
   */
  add(rgba: Uint8Array | Uint8ClampedArray, left: number, top: number, width: number, height: number): void {
    const { from, to, sums } = this;
    const row = new Float64Array(to.width * 4);
    for (let y = 0; y < height; y += 1) {
      // --- Step 1: One row, shared out across. Source pixel j spans
      // [j*to, (j+1)*to) and result pixel i spans [i*from, (i+1)*from), so a
      // source pixel touches at most two result pixels, by whole amounts ---
      row.fill(0);
      let first = to.width;
      let last = 0;
      for (let x = 0; x < width; x += 1) {
        const at = (y * width + x) * 4;
        const alpha = rgba[at + 3] as number;
        if (alpha === 0) continue;
        const j = left + x;
        const i = Math.floor((j * to.width) / from.width);
        const here = Math.min(to.width, (i + 1) * from.width - j * to.width);
        const red = (rgba[at] as number) * alpha;
        const green = (rgba[at + 1] as number) * alpha;
        const blue = (rgba[at + 2] as number) * alpha;
        for (let part = 0, weight = here, bin = i * 4; part < 2 && weight > 0; part += 1, weight = to.width - here, bin += 4) {
          row[bin] = (row[bin] as number) + red * weight;
          row[bin + 1] = (row[bin + 1] as number) + green * weight;
          row[bin + 2] = (row[bin + 2] as number) + blue * weight;
          row[bin + 3] = (row[bin + 3] as number) + alpha * weight;
        }
        first = Math.min(first, i);
        last = Math.max(last, Math.min(to.width - 1, i + 1));
      }

      // --- Step 2: The row into the one or two result rows it covers ---
      const j = top + y;
      const i = Math.floor((j * to.height) / from.height);
      const here = Math.min(to.height, (i + 1) * from.height - j * to.height);
      for (let part = 0, weight = here, line = i; part < 2 && weight > 0; part += 1, weight = to.height - here, line += 1) {
        const base = line * to.width * 4;
        for (let k = first * 4; k < (last + 1) * 4; k += 1) {
          sums[base + k] = (sums[base + k] as number) + (row[k] as number) * weight;
        }
      }
    }
  }

  /** @brief The copy. A wholly transparent pixel is black and clear. */
  finish(): RgbaPicture {
    const { from, to, sums } = this;
    const rgba = new Uint8ClampedArray(to.width * to.height * 4);
    const area = from.width * from.height;
    for (let at = 0; at < rgba.length; at += 4) {
      const alpha = sums[at + 3] as number;
      if (alpha === 0) continue;
      rgba[at] = Math.round((sums[at] as number) / alpha);
      rgba[at + 1] = Math.round((sums[at + 1] as number) / alpha);
      rgba[at + 2] = Math.round((sums[at + 2] as number) / alpha);
      rgba[at + 3] = Math.round(alpha / area);
    }
    return { width: to.width, height: to.height, rgba };
  }
}
