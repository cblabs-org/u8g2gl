/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/catalogue/font-widths.ts
 * Purpose: Whether a built-in U8G2 font is fixed-width, from its measured
 *          characters. Its name cannot say: more than half of the fixed-width
 *          fonts, `u8g2_font_5x7_tf` among them, are not named `m` or `8`.
 * Description: Reads `u8g2-font-widths.json`, which the catalogue build
 *              measures from U8G2's own font data (font-width-builder.ts). No
 *              Node imports.
 *
 * Exports:
 * - fontWidths(): A font's narrowest and widest character
 */

import table from '../../data/u8g2-font-widths.json' with { type: 'json' };

const WIDTHS = new Map(Object.entries(table));

/**
 * @brief A built-in font's narrowest and widest character, in pixels.
 * @param name The font's name, e.g. `u8g2_font_5x7_tf`.
 * @return The two, equal for a fixed-width font; undefined for a font U8G2 does not have.
 */
export function fontWidths(name: string): { readonly narrowest: number; readonly widest: number } | undefined {
  const [narrowest, widest] = WIDTHS.get(name) ?? [];
  return narrowest === undefined || widest === undefined ? undefined : { narrowest, widest };
}
