/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/catalogue/font-list.ts
 * Purpose: U8G2's built-in fonts as a list that can be searched by what an
 *          author needs to know first: how tall a font is and which characters
 *          it has. A font too tall for its element is cut off without a word,
 *          and a character it lacks is simply not drawn, so both have to be
 *          looked up before the picture shows them.
 * Description: Joins the extracted height and widths of every font to what its
 *              name says (`fontFacts()`). A character set the name does not
 *              say is reported as unknown, never guessed. Not re-exported by the catalogue's
 *              index, so the designer does not carry the heights twice. No
 *              Node imports.
 *
 * Exports:
 * - BuiltinFont:    One font
 * - BUILTIN_FONTS:  Every one, shortest first
 * - FONT_CHARSETS:  Every character set's name, with what it holds
 * - STARTING_FONTS: A few good ones, by size
 */

import heights from '../../data/u8g2-font-heights.json' with { type: 'json' };
import { compareCodeUnits } from '../order.js';
import { fontWidths } from './font-widths.js';
import { FONT_SETS, fontFacts, type FontSet } from './font-facts.js';

/** One of U8G2's built-in fonts. */
export interface BuiltinFont {
  readonly name: string;
  /**
   * Pixels from the top of its tallest character to the bottom of its lowest:
   * the height of element that cuts none of them off. Not the number in its
   * name, which is often smaller.
   */
  readonly height: number;
  /** Its set's name in {@link FONT_CHARSETS}; null when the font's name does not say. */
  readonly charset: string | null;
  /** Whether every character is equally wide: measured, as its name often does not say. */
  readonly fixedWidth: boolean;
  /** True when it needs U8G2_USE_LARGE_FONTS defined in the build. */
  readonly large: boolean;
}

// charsetName
// A set as a word: a standard map's own word (`full`), else its postfix. One
// postfix is spelt like a standard map's word and holds something else.
function charsetName(set: FontSet): string {
  if (!set.standard && set.code === 'extended') return 'extended_latin';
  return set.standard ? set.label.slice(0, set.label.indexOf(' ')) : set.code === '' ? 'custom' : set.code;
}

/** Every character set's name and what it holds: the standard five, then the custom ones. */
export const FONT_CHARSETS: ReadonlyMap<string, string> = new Map(FONT_SETS.map((set) => [charsetName(set), set.label]));

/** Every built-in font, shortest first, then by name. */
export const BUILTIN_FONTS: readonly BuiltinFont[] = Object.entries(heights as Readonly<Record<string, number>>)
  .map(([name, height]): BuiltinFont => {
    const { set, large } = fontFacts(name);
    const widths = fontWidths(name);
    return { name, height, charset: set === undefined ? null : charsetName(set), fixedWidth: widths !== undefined && widths.narrowest === widths.widest, large };
  })
  .sort((a, b) => a.height - b.height || compareCodeUnits(a.name, b.name));

/**
 * A first choice at each useful size. The text fonts have the full set, so `°`
 * and accents draw; the large ones are digits only, which is what a big
 * reading or a clock needs and is far smaller in flash.
 */
export const STARTING_FONTS: readonly string[] = [
  'u8g2_font_4x6_tf',
  'u8g2_font_5x7_tf',
  'u8g2_font_6x10_tf',
  'u8g2_font_6x12_tf',
  'u8g2_font_profont12_mf',
  'u8g2_font_helvB08_tf',
  'u8g2_font_7x14B_tf',
  'u8g2_font_9x15_tf',
  'u8g2_font_10x20_tf',
  'u8g2_font_logisoso16_tn',
  'u8g2_font_logisoso24_tn',
  'u8g2_font_logisoso32_tn',
  'u8g2_font_open_iconic_all_1x_t',
];
