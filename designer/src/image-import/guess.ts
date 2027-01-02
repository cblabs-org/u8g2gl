/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/guess.ts
 * Purpose: The settings an import starts on, guessed from the picture, so that
 *          a logo or a photo usually looks right before anything is touched:
 *          a dark drawing on white should light up as the drawing, and a photo
 *          should keep its shading.
 * Description: Flat art (a transparent background, or most pixels near a few
 *              grey tones) starts on threshold, and starts inverted when it is
 *              dark on a light or transparent ground. Anything else is a photo:
 *              Floyd-Steinberg, not inverted. The ground is judged from the
 *              picture's border. The size keeps the picture's shape, fits the
 *              display and is never larger than the picture. Pure: no DOM.
 *
 * Exports:
 * - DisplaySize:     The display to fit
 * - guessSettings(): The starting settings for a picture
 */

import { defaultSettings, type ImportSettings } from './import-settings';
import { greyOf, type RgbaPicture } from './resample';

/** The size of the display the image is for. */
export interface DisplaySize {
  /** Pixels across. */
  readonly width: number;
  /** Pixels down. */
  readonly height: number;
}

/** How many tones flat art may be made of. */
const TONES = 3;
/** Grey levels either side of a tone that still count as it. */
const TONE_REACH = 12;
/** The share of pixels within those tones that makes a picture flat art. */
const FLAT_SHARE = 0.85;
/** How much darker than a light ground a pixel must be to count as drawing. */
const DRAWING_CONTRAST = 48;

/** What one pass over the picture finds. */
interface Tally {
  /** Opaque pixels at each grey value. */
  readonly histogram: Float64Array;
  /** Opaque pixels in all. */
  readonly opaque: number;
  /** Opaque border pixels at each grey value. */
  readonly border: Float64Array;
  /** True when at least half the border is transparent. */
  readonly clearBorder: boolean;
}

// tally
// Counts grey values, overall and around the edge.
//   picture — the source pixels
function tally({ width, height, rgba }: RgbaPicture): Tally {
  const histogram = new Float64Array(256);
  const border = new Float64Array(256);
  let opaque = 0;
  let edge = 0;
  let clear = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const onEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      edge += onEdge ? 1 : 0;
      if ((rgba[offset + 3] as number) < 128) {
        clear += onEdge ? 1 : 0;
        continue;
      }
      const grey = greyOf(rgba, offset);
      histogram[grey] = (histogram[grey] as number) + 1;
      opaque += 1;
      if (onEdge) {
        border[grey] = (border[grey] as number) + 1;
      }
    }
  }
  return { histogram, opaque, border, clearBorder: clear * 2 >= edge };
}

// toneShare
// The share of opaque pixels within the few most crowded bands of grey.
//   histogram — pixels at each grey value
//   opaque    — their total
function toneShare(histogram: Float64Array, opaque: number): number {
  const left = Float64Array.from(histogram);
  let covered = 0;
  for (let tone = 0; tone < TONES; tone += 1) {
    let best = 0;
    let bestSum = -1;
    for (let centre = 0; centre < 256; centre += 1) {
      let sum = 0;
      for (let grey = Math.max(0, centre - TONE_REACH); grey <= Math.min(255, centre + TONE_REACH); grey += 1) {
        sum += left[grey] as number;
      }
      if (sum > bestSum) {
        best = centre;
        bestSum = sum;
      }
    }
    covered += bestSum;
    left.fill(0, Math.max(0, best - TONE_REACH), Math.min(256, best + TONE_REACH + 1));
  }
  return opaque === 0 ? 1 : covered / opaque;
}

// medianOf
// The middle grey value of a histogram.
//   histogram — pixels at each grey value, not all zero
function medianOf(histogram: Float64Array): number {
  const half = histogram.reduce((sum, count) => sum + count, 0) / 2;
  let seen = 0;
  let grey = 0;
  while (grey < 255 && (seen += histogram[grey] as number) < half) {
    grey += 1;
  }
  return grey;
}

// darkOnLight
// Whether flat art is a dark drawing on a light or transparent ground.
//   counts — the picture's tally
function darkOnLight({ histogram, opaque, border, clearBorder }: Tally): boolean {
  if (opaque === 0) {
    return false;
  }
  // With no ground of its own, the drawing is all the opaque pixels.
  if (clearBorder) {
    return medianOf(histogram) < 128;
  }
  const ground = medianOf(border);
  // A plain light picture has no drawing, and inverting it would blank it.
  return ground >= 128 && histogram.subarray(0, Math.max(0, ground - DRAWING_CONTRAST)).some((count) => count > 0);
}

/**
 * @brief Guesses the settings to start an import with.
 *
 * @param picture The source pixels, at least 1 by 1.
 * @param display The display to fit, each side at least 1.
 * @return Settings for the whole picture: the size, the method and whether to
 *         invert; the other adjustments are neutral.
 */
export function guessSettings(picture: RgbaPicture, display: DisplaySize): ImportSettings {
  // --- Step 1: Fit the display, keeping the shape and never enlarging ---
  const scale = Math.min(1, display.width / picture.width, display.height / picture.height);

  // --- Step 2: Flat art or a photo ---
  const counts = tally(picture);
  const flat = counts.clearBorder || toneShare(counts.histogram, counts.opaque) >= FLAT_SHARE;

  return {
    ...defaultSettings(picture.width, picture.height),
    width: Math.max(1, Math.round(picture.width * scale)),
    height: Math.max(1, Math.round(picture.height * scale)),
    method: flat ? 'threshold' : 'floyd-steinberg',
    invert: flat && darkOnLight(counts),
  };
}
