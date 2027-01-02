/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/reduce.ts
 * Purpose: The second half of an import: grey pixels to one bit each, adjusted
 *          and then dithered, as the `XbmImage` the window previews and the
 *          project keeps. A set bit is a lit pixel.
 * Description: Brightness, then contrast, then one of four reductions. Bright
 *              pixels light unless `invert` is set, which flips the choice for
 *              every opaque pixel. A pixel less than half opaque is never lit
 *              and takes no part in error diffusion. The diffusing methods run
 *              left to right, top to bottom; Floyd-Steinberg shares the error
 *              exactly as `png-to-xbm.ts` does. Pure: no DOM.
 *
 * Exports:
 * - ReduceSettings: The settings that act on grey pixels
 * - reduce():       Grey pixels to a 1-bit image
 */

import type { XbmImage } from '@u8g2gl/core/images/index.js';
import type { ImportSettings } from './import-settings';
import type { GreyPicture } from './resample';

/** The part of the import settings that acts on grey pixels. */
export type ReduceSettings = Pick<ImportSettings, 'brightness' | 'contrast' | 'threshold' | 'method' | 'invert'>;

/** The 4 by 4 Bayer matrix, row by row: the order in which pixels turn on. */
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Alpha below this is under half, and so transparent. */
const OPAQUE_FROM = 128;

// clampByte
// A grey value held to 0..255.
//   value — any number
function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

// adjustmentTable
// Brightness then contrast, for each of the 256 grey values. Contrast turns
// about mid grey: -100 makes everything mid grey, +100 is close to black and white.
//   brightness, contrast — -100..100
function adjustmentTable(brightness: number, contrast: number): Uint8Array {
  const shift = (brightness * 255) / 100;
  const c = (contrast * 255) / 100;
  const factor = (259 * (c + 255)) / (255 * (259 - c));
  return Uint8Array.from({ length: 256 }, (_, grey) => {
    const brightened = clampByte(grey + shift);
    return Math.round(clampByte(factor * (brightened - 128) + 128));
  });
}

// diffuse
// Decides which pixels are bright by error diffusion.
//   values — working grey values, overwritten; may leave 0..255
//   opaque — whether a pixel takes part
//   settings — the threshold, and which kernel
//   width, height — of both arrays
function diffuse(
  values: Int32Array,
  opaque: (index: number) => boolean,
  { threshold, method }: ReduceSettings,
  width: number,
  height: number,
): Uint8Array {
  const bright = new Uint8Array(width * height);
  const add = (x: number, y: number, amount: number): void => {
    if (x >= 0 && x < width && y < height) {
      values[y * width + x] = (values[y * width + x] as number) + amount;
    }
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (!opaque(index)) {
        continue;
      }
      const value = clampByte(values[index] as number);
      const on = value >= threshold;
      bright[index] = on ? 1 : 0;
      const error = value - (on ? 255 : 0);
      if (method === 'atkinson') {
        // Six neighbours get an eighth each; the other two eighths are dropped,
        // which is what keeps Atkinson's dark and light areas clean.
        const share = Math.trunc(error / 8);
        add(x + 1, y, share);
        add(x + 2, y, share);
        add(x - 1, y + 1, share);
        add(x, y + 1, share);
        add(x + 1, y + 1, share);
        add(x, y + 2, share);
      } else {
        // The below-right pixel takes the remainder, so no error is lost.
        const right = Math.trunc((7 * error) / 16);
        const belowLeft = Math.trunc((3 * error) / 16);
        const below = Math.trunc((5 * error) / 16);
        add(x + 1, y, right);
        add(x - 1, y + 1, belowLeft);
        add(x, y + 1, below);
        add(x + 1, y + 1, error - right - belowLeft - below);
      }
    }
  }
  return bright;
}

/**
 * @brief Reduces grey pixels to a 1-bit image.
 *
 * @param picture  Grey and alpha, from `resample()`.
 * @param settings Adjustments, threshold, method and inversion.
 * @return The image in XBM packing, its set bits the lit pixels.
 */
export function reduce(picture: GreyPicture, settings: ReduceSettings): XbmImage {
  const { width, height, grey, alpha } = picture;
  const { threshold, method, invert } = settings;

  // --- Step 1: Brightness and contrast ---
  const table = adjustmentTable(settings.brightness, settings.contrast);
  const values = new Int32Array(width * height);
  for (let i = 0; i < values.length; i += 1) {
    values[i] = table[grey[i] as number] as number;
  }
  const opaque = (index: number): boolean => (alpha[index] as number) >= OPAQUE_FROM;

  // --- Step 2: Which pixels are bright ---
  let isBright: (index: number, x: number, y: number) => boolean;
  if (method === 'threshold') {
    isBright = (index) => (values[index] as number) >= threshold;
  } else if (method === 'ordered') {
    // Cutoffs spread evenly over the grey range and centred on the threshold.
    isBright = (index, x, y) => {
      const step = BAYER_4[(y & 3) * 4 + (x & 3)] as number;
      return (values[index] as number) >= threshold + ((step + 0.5) / 16 - 0.5) * 255;
    };
  } else {
    const diffused = diffuse(values, opaque, settings, width, height);
    isBright = (index) => diffused[index] === 1;
  }

  // --- Step 3: Light the bright pixels, or the dark ones, in XBM packing ---
  const stride = Math.ceil(width / 8);
  const bytes: number[] = new Array<number>(stride * height).fill(0);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (opaque(index) && isBright(index, x, y) !== invert) {
        const at = y * stride + (x >> 3);
        bytes[at] = (bytes[at] as number) | (1 << (x & 7));
      }
    }
  }
  return { width, height, bytes };
}
