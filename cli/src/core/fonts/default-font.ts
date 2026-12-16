/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/fonts/default-font.ts
 * Purpose: The one font a project starts with. A label needs a declared font
 *          to render, so a new project that declared none would refuse the
 *          first label dropped on it; naming the font once here keeps
 *          `u8g2gl init` and the designer's palette agreeing on which.
 * Description: A single `<builtin>` U8G2 font name. Small (6×10), with the
 *              printable ASCII range (`_tr`), so it fits the smallest panels
 *              and costs little flash.
 *
 * Exports:
 * - DEFAULT_LABEL_FONT: The font a new project declares, and the palette uses when a project declares none
 */

/**
 * The font a new project declares in `globals.xml` (`u8g2gl init`), and the
 * one the designer's palette declares and uses for a label inserted into a
 * project that declares no font. A U8G2 `<builtin>` name, so it is written as
 * U8G2 spells it (§13.4: builtin names are exempt from the naming rule).
 */
export const DEFAULT_LABEL_FONT = 'u8g2_font_6x10_tr';
