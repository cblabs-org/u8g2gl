/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/points.ts
 * Purpose: How a `type="points"` attribute, a polygon's corners, is written.
 *          The checks, the generator, the scene and the designer's canvas and
 *          panel all read and write the same text, so how it is spelled lives
 *          here once.
 * Description: `0,0 20,5 8,30`: x then y of each corner in whole pixels, with
 *              commas or spaces between the numbers, as SVG's `points` takes
 *              them. Corners are relative to the element's own `x` and `y`, so
 *              one may be negative. Numbers only: neither an expression nor a
 *              constant, which `x` and `y` take. Isomorphic.
 *
 * Exports:
 * - Corner:          One corner, from the element's x and y
 * - PointsReading:   A list read, or what is wrong with it
 * - MIN_CORNERS, MAX_CORNERS: How many a shape may have
 * - readPoints():    Read a list, as far as it is a list of whole numbers
 * - pointsProblem(): Why a list cannot be drawn, in words, or undefined
 * - cornersOf():     A list's corners, or undefined when it cannot be drawn
 * - writePoints():   Spell corners as the attribute's text
 * - rewritePoints(): Spell moved corners, keeping the spacing of the text they came from
 */

/** One corner, in pixels from the element's own x and y. */
export interface Corner {
  readonly x: number;
  readonly y: number;
}

/** A corner list's numbers as written, or the text that is not one. */
export type PointsReading =
  | { readonly numbers: readonly number[] }
  | { readonly offending: string };

/** The fewest corners a shape has; the runtime's `u8g2gl_points` asserts the same two. */
export const MIN_CORNERS = 3;
/** The most: the runtime keeps one row's crossings on the stack. */
export const MAX_CORNERS = 64;

/** What the runtime's `int16_t` corner holds. */
const INT16 = { min: -32768, max: 32767 } as const;

/** What separates two numbers: a comma, spaces, or both, but never two commas. */
const SEPARATOR = /\s*,\s*|\s+/;
const WHOLE_NUMBER = /^[+-]?\d+$/;

/**
 * @brief Reads a corner list's numbers.
 *
 * @param text The attribute's value.
 * @return The numbers in order, or the first piece that is not a whole number.
 */
export function readPoints(text: string): PointsReading {
  const trimmed = text.trim();
  if (trimmed === '') return { numbers: [] };
  const pieces = trimmed.split(SEPARATOR);
  const offending = pieces.find((piece) => !WHOLE_NUMBER.test(piece));
  return offending === undefined ? { numbers: pieces.map((piece) => Number(piece) + 0) } : { offending };
}

/**
 * @brief Why a corner list cannot be drawn.
 *
 * @param text The attribute's value.
 * @return What is wrong, as the end of a sentence about the attribute, or
 *         undefined when it is fine.
 */
export function pointsProblem(text: string): string | undefined {
  const example = 'write each corner as x,y in whole pixels, such as 0,0 20,5 8,30';
  const reading = readPoints(text);
  if ('offending' in reading) {
    if (reading.offending === '') return `has a comma with no number beside it: ${example}`;
    if (/^[+-]?\d*\.\d+$/.test(reading.offending)) return `has ${reading.offending}, which is not a whole pixel: ${example}`;
    return `has '${reading.offending}', which is not a number: ${example}. To move the whole shape, use x and y, which can be worked out or bound`;
  }
  const { numbers } = reading;
  const outside = numbers.find((value) => value < INT16.min || value > INT16.max);
  if (outside !== undefined) return `has ${outside}, outside what a coordinate holds (${INT16.min} to ${INT16.max})`;
  if (numbers.length % 2 !== 0) return `has ${numbers.length} numbers, so its last corner has an x and no y: ${example}`;
  const corners = numbers.length / 2;
  if (corners < MIN_CORNERS) return `has ${corners === 1 ? '1 corner' : `${corners} corners`}, and a shape needs at least ${MIN_CORNERS}`;
  if (corners > MAX_CORNERS) return `has ${corners} corners, and a shape can have at most ${MAX_CORNERS}`;
  return undefined;
}

/**
 * @brief A corner list's corners.
 *
 * @param text The attribute's value.
 * @return The corners in order; undefined when the list cannot be drawn.
 */
export function cornersOf(text: string): readonly Corner[] | undefined {
  const reading = readPoints(text);
  if ('offending' in reading || pointsProblem(text) !== undefined) return undefined;
  const corners: Corner[] = [];
  for (let i = 0; i + 1 < reading.numbers.length; i += 2) {
    corners.push({ x: reading.numbers[i] ?? 0, y: reading.numbers[i + 1] ?? 0 });
  }
  return corners;
}

/** @brief Spells corners as the attribute's text: `0,0 20,5 8,30`. */
export function writePoints(corners: readonly Corner[]): string {
  return corners.map(({ x, y }) => `${x},${y}`).join(' ');
}

/**
 * @brief Spells corners as the attribute's text, with the spacing of the text
 *        they came from when there are as many as before. A list written over
 *        several lines comes back on one: an edit would spell each break as
 *        `&#10;` (`encodeAttributeValue()`), which nobody reads as a list.
 *
 * @param text    The list as it is written now.
 * @param corners The corners it is to hold.
 */
export function rewritePoints(text: string, corners: readonly Corner[]): string {
  const numbers = corners.flatMap(({ x, y }) => [x, y]);
  const reading = readPoints(text);
  if ('offending' in reading || reading.numbers.length !== numbers.length) return writePoints(corners);
  let next = 0;
  return text.replace(/\s*[\r\n]\s*/g, ' ').replace(/[+-]?\d+/g, () => String(numbers[next++] ?? 0));
}
