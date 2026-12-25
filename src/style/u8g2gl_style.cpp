/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/style/u8g2gl_style.cpp
 * Purpose: Implements the merge that composes one style over another. The
 *          setters and builders are constexpr, so they are in the header: a
 *          `const` style is worked out by the compiler, not by this file.
 *
 * Description: merge_from and clear
 *
 * Implements:
 * - u8g2gl_style: property storage with an explicit set mask
 *
 *     Composition:
 *     - merge_from():          Lay another style's set properties over this one
 *     - clear():               Forget every set property
 */
#include "style/u8g2gl_style.h"

// u8g2gl_style::merge_from
// Composes another style over this one: every property @p other explicitly set
// replaces the corresponding property here, unless @p keep_mask names it, and
// everything it left unset is untouched. Used to lay an applied style over an
// element's look, and a focus style over both (§10).
//
// Written as one explicit block per property rather than a loop over the mask.
// A loop would need a table mapping each bit to a field offset, which is more
// machinery, harder to read, and no smaller once the table is counted — the
// property set is fixed and small by design (§10).
//   other     — the style to merge in; only its set properties are copied
//   keep_mask — properties left as they are, whatever other sets
void u8g2gl_style::merge_from(const u8g2gl_style& other, uint16_t keep_mask) {
    const uint16_t take = static_cast<uint16_t>(other.set_mask & ~keep_mask);
    if (take & U8G2GL_STYLE_FONT) {
        font = other.font;
    }
    if (take & U8G2GL_STYLE_DRAW_COLOR) {
        draw_color = other.draw_color;
    }
    if (take & U8G2GL_STYLE_INVERT) {
        invert = other.invert;
    }
    if (take & U8G2GL_STYLE_PADDING) {
        padding = other.padding;
    }
    if (take & U8G2GL_STYLE_BORDER) {
        border = other.border;
    }
    if (take & U8G2GL_STYLE_RADIUS) {
        radius_ = other.radius_;
        rounded_box_ = other.rounded_box_;  // the drawing travels with its radius
    }
    if (take & U8G2GL_STYLE_ALIGN) {
        align = other.align;
    }
    if (take & U8G2GL_STYLE_VALIGN) {
        valign = other.valign;
    }
    if (take & U8G2GL_STYLE_FONT_MODE) {
        font_mode = other.font_mode;
    }
    if (take & U8G2GL_STYLE_BITMAP_MODE) {
        bitmap_mode = other.bitmap_mode;
    }
    set_mask = static_cast<uint16_t>(set_mask | take);
}

// u8g2gl_style::clear
// Back to a default-constructed style, which is the one statement of the
// defaults.
void u8g2gl_style::clear() {
    *this = u8g2gl_style();
}
