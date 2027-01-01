/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw_arrows.cpp
 *
 * Purpose: Implements the arrows of a control that is adjusted.
 *
 * Description: Triangles made of vertical lines, so that they link no more of
 *              U8G2 than a text does
 *
 * Implements:
 * - draw_arrow(): One arrow, hollow or solid (file scope)
 * - u8g2gl_draw_adjust_arrows()
 */
#include "draw/u8g2gl_draw_arrows.h"
#include "core/u8g2gl_coord.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// draw_arrow
// A triangle pointing left or right, one vertical line in each column, so it
// links no more of U8G2 than a text does. Each column is one pixel taller at
// both ends than the one before it.
//   display — U8G2 display driver instance, the draw colour set
//   tip     — the column of the point
//   middle  — the row the point is on
//   columns — how many columns it has
//   right   — whether it points right
//   solid   — filled, or only its edge
void draw_arrow(U8G2& display, int16_t tip, int16_t middle, int16_t columns, bool right, bool solid) {
    for (int16_t i = 0; i < columns; ++i) {
        const u8g2_uint_t x = u8g2gl_coord_pos(right ? tip - i : tip + i);
        if (solid || i == 0 || i == columns - 1) {
            display.drawVLine(x, u8g2gl_coord_pos(middle - i), static_cast<u8g2_uint_t>(2 * i + 1));
        } else {
            display.drawVLine(x, u8g2gl_coord_pos(middle - i), 1);
            display.drawVLine(x, u8g2gl_coord_pos(middle + i), 1);
        }
    }
}

}  // namespace

// u8g2gl_draw_adjust_arrows
//   display     — U8G2 display driver instance, font and draw colour set
//   left, right — the columns of the two points
//   text_y      — the row the line of text is drawn at
//   down, up    — which arrows to draw: the left, the right
//   solid       — filled, or only the edge
void u8g2gl_draw_adjust_arrows(U8G2& display, int16_t left, int16_t right, int16_t text_y, bool down, bool up,
                               bool solid) {
    const int16_t capital = display.getU8g2()->font_info.ascent_A;
    const int16_t columns = static_cast<int16_t>(capital > 5 ? (capital + 1) / 2 : 3);
    const int16_t middle = static_cast<int16_t>(text_y + display.getAscent() - 1 - (capital - 1) / 2);
    if (down) {
        draw_arrow(display, left, middle, columns, false, solid);
    }
    if (up) {
        draw_arrow(display, right, middle, columns, true, solid);
    }
}
