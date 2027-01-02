/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/samples/series-readings.ts
 * Purpose: A series's sample readings (design_spec §8.1) as the author types,
 *          pastes and makes them: the text of a list of readings, both ways,
 *          and the four shapes that fill a series without typing one.
 * Description: Pure. Text is numbers with anything usual between them, so a
 *              spreadsheet column, a CSV line and a JSON array all paste. A
 *              missing reading is the word `gap`. A shape is made of whole
 *              numbers between two ends; the random walk takes its source of
 *              chance, so a test can repeat one.
 *
 * Exports:
 * - SERIES_SHAPES, SeriesShape: The shapes, in the order they are offered
 * - readingsText():    Readings as the author edits them
 * - parseReadings():   Typed or pasted text as readings, or why not
 * - shapeReadings():   A shape's readings
 * - usualRange():      The two ends a shape is first offered between
 */

import type { SampleReadings } from '@u8g2gl/core/samples/sample-set.js';

/** The shapes a series can be filled with, by id, with what the button says and its tooltip. */
export const SERIES_SHAPES = [
  { id: 'wave', label: 'Wave', help: 'Two smooth waves, as a day and night temperature makes' },
  { id: 'ramp', label: 'Ramp', help: 'A straight climb from the lowest to the highest' },
  { id: 'walk', label: 'Random walk', help: 'Small random steps up and down, different each time' },
  { id: 'spikes', label: 'Spikes', help: 'The lowest, with every eighth reading the highest' },
] as const;

/** One of them. */
export type SeriesShape = (typeof SERIES_SHAPES)[number]['id'];

/** What a missing reading is written as, and what else is read as one. */
const GAP = 'gap';
const GAPS: ReadonlySet<string> = new Set([GAP, 'null', 'nan', '-']);

/** How many waves a wave has, and how far apart spikes are. */
const WAVES = 2;
const SPIKE_EVERY = 8;

/** The largest step of a random walk, as a part of the range. */
const WALK_STEP = 0.15;

/** @brief Readings as text to edit: `201, 204, gap, 215`. */
export function readingsText(readings: readonly unknown[]): string {
  return readings.map((reading) => (reading === null ? GAP : String(reading))).join(', ');
}

/**
 * @brief Typed or pasted text as readings, the oldest first.
 *
 * A number the series cannot hold is still read, so that it is shown with what
 * is wrong with it, as any other sample value is.
 *
 * @param text Numbers separated by commas, spaces, tabs, semicolons or lines,
 *             in square brackets or not.
 * @return The readings, or the first word that is not one.
 */
export function parseReadings(text: string): { readonly ok: true; readonly readings: SampleReadings } | { readonly ok: false; readonly reason: string } {
  const words = text.replace(/^\s*\[|\]\s*$/g, '').split(/[\s,;]+/).filter((word) => word !== '');
  const readings: (number | null)[] = [];
  for (const word of words) {
    const missing = GAPS.has(word.toLowerCase());
    const reading = Number(word);
    if (!missing && !Number.isFinite(reading)) return { ok: false, reason: `'${word}' is not a number. Write ${GAP} for a missing reading.` };
    readings.push(missing ? null : reading);
  }
  return { ok: true, readings };
}

/**
 * @brief A shape's readings: whole numbers from one end to the other.
 *
 * @param shape  Which.
 * @param count  How many.
 * @param low    The lowest reading.
 * @param high   The highest; the two are taken in either order.
 * @param random From 0 up to 1, for the random walk.
 */
export function shapeReadings(shape: SeriesShape, count: number, low: number, high: number, random: () => number = Math.random): readonly number[] {
  const [from, to] = [Math.round(Math.min(low, high)), Math.round(Math.max(low, high))];
  const span = to - from;
  const at = (part: number): number => from + Math.round(span * part);
  let walked = 0.5;
  return Array.from({ length: count }, (_, i) => {
    switch (shape) {
      case 'wave':
        return at(0.5 + 0.5 * Math.sin((2 * Math.PI * WAVES * i) / count));
      case 'ramp':
        return at(count < 2 ? 0 : i / (count - 1));
      case 'walk':
        walked = Math.min(1, Math.max(0, walked + (random() * 2 - 1) * WALK_STEP));
        return at(walked);
      case 'spikes':
        return i % SPIKE_EVERY === SPIKE_EVERY / 2 ? to : from;
    }
  });
}

/**
 * @brief The two ends a shape is first offered between: those of the readings
 *        there are, else 0 to 100, which every type holds.
 */
export function usualRange(readings: readonly unknown[]): readonly [number, number] {
  let [low, high] = [Infinity, -Infinity];
  for (const reading of readings) {
    if (typeof reading !== 'number' || !Number.isFinite(reading)) continue;
    low = Math.min(low, reading);
    high = Math.max(high, reading);
  }
  return low < high ? [low, high] : [0, 100];
}
