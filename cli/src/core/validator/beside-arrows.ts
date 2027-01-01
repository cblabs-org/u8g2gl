/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/beside-arrows.ts
 * Purpose: Whether the widest text an adjusted element can show fits its
 *          width with an arrow at each side of it.
 * Description: The width is a lower bound, the font's narrowest character for
 *              each of the text's, so a warning is never wrong. With a
 *              fixed-width font it is exact. A `<bdf>` font is not measured.
 *
 * Exports:
 * - TooWide:           A text that cannot fit, and the widths that say so
 * - tooWideForArrows(): The widest of some texts, when it cannot fit
 */

import { fontWidths } from '../catalogue/font-widths.js';
import { geometryBindingFor, type ResolvedElement } from '../resolver/index.js';
import { namedStyles } from '../schema/widget-node.js';
import type { StyleScope } from './validate-widget-props.js';

/** The two arrows beside a text, each at its smallest, and a pixel's gap from each. */
const ARROWS = 8;

/** A text that cannot fit its element beside the arrows. */
export interface TooWide {
  readonly text: string;
  readonly font: string;
  /** The element's width, in pixels. */
  readonly width: number;
  /** The least the text and its arrows take, in pixels. */
  readonly needed: number;
}

/**
 * @brief The widest of some texts, when it cannot fit its element with an
 *        arrow at each side.
 *
 * @param element The resolved element.
 * @param styles  The named styles in scope, which may give its font.
 * @param texts   Every text it can show, or the ones that can be widest.
 * @return The text and the widths; undefined when it may fit, or when the
 *         element's width or font is not known here.
 */
export function tooWideForArrows(element: ResolvedElement, styles: StyleScope, texts: readonly string[]): TooWide | undefined {
  const { node } = element;
  const attribute = (key: string): string | undefined => {
    const value = node.attributes[key];
    return typeof value === 'string' ? value : undefined;
  };

  // --- Step 1: The width, unless a subject sets it while the sketch runs ---
  const width = element.geometry.width?.value;
  if (width === undefined || attribute(geometryBindingFor('width').binding) !== undefined) return undefined;

  // --- Step 2: The font: the element's own, or the last named style's that has one ---
  let font = attribute('font') ?? node.styleOverrides['font'];
  if (font === undefined) {
    for (const style of namedStyles(node)) font = styles.get(style)?.font ?? font;
  }
  const narrowest = font === undefined ? undefined : fontWidths(font)?.narrowest;
  if (font === undefined || narrowest === undefined) return undefined;

  // --- Step 3: The text with the most characters, the first of equals ---
  const text = texts.reduce((a, b) => ([...b].length > [...a].length ? b : a), '');
  const needed = [...text].length * narrowest + ARROWS;
  return needed > width ? { text, font, width, needed } : undefined;
}
