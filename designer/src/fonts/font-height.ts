/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/fonts/font-height.ts
 * Purpose: The pixel height of a font a project uses, where the page can know
 *          it: what the panel shows beside a font, and how tall an element
 *          dropped with that font starts.
 * Description: A font's height is its glyph box's, byte 10 of a U8G2 font
 *              header (max_char_height). A compiled `<bdf>` font's bytes are in
 *              the page. A built-in font's glyphs are in the editor Wasm, not
 *              in the page, so its height is the same byte read from U8G2's own
 *              font data when the catalogue was built
 *              (`u8g2-font-heights.json`).
 *
 * Exports:
 * - fontHeight(): One font's height in pixels
 */

import FONT_HEIGHTS from '@u8g2gl/data/u8g2-font-heights.json' with { type: 'json' };
import type { Globals } from '@u8g2gl/core/schema/globals.js';
import type { CompiledAssets } from '../pipeline/live-pipeline';

/** Each bundled U8G2 font's pixel height, by symbol, as the catalogue build read it. */
const BUILTIN_FONT_HEIGHTS: Readonly<Record<string, number | undefined>> = FONT_HEIGHTS;

/** The U8G2 font header byte that holds the glyph box's height. */
const HEIGHT_BYTE = 10;

/**
 * @brief One font's height in pixels.
 *
 * @param name   The font's name, as an element's `font` gives it.
 * @param fonts  The project's declared fonts. A name not among them is read as
 *               a built-in's.
 * @param assets The compiled assets, if any.
 * @return The height; undefined for a `<bdf>` font not compiled yet, or a
 *         built-in U8G2 does not bundle.
 */
export function fontHeight(name: string, fonts: Globals['fonts'], assets: CompiledAssets | undefined): number | undefined {
  const declared = fonts.find((font) => font.name === name);
  return declared === undefined || declared.kind === 'builtin' ? BUILTIN_FONT_HEIGHTS[name] : assets?.fonts.get(name)?.bytes[HEIGHT_BYTE];
}
