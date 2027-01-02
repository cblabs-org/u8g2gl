/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinner/u8g2gl_spinner_arc.cpp
 *
 * Purpose: Draws the spinner that is an arc. In a file of its own, so a design
 *          without one links none of this. Not u8g2gl_draw_arc(): its rings draw
 *          some pixels twice, which xor would undo, and need an odd size.
 *
 * Description: Three quarters of a ring, row by row
 *
 * Implements:
 * - in_gap():           Whether a pixel is in the quarter left out
 * - draw_arc():         The arc at one step
 * - u8g2gl_spinner_arc: The kind that names draw_arc()
 */
#include "widgets/spinner/u8g2gl_spinner.h"
#include "draw/u8g2gl_draw.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// in_gap
// Turns the pixel back by the whole quarters of the step, which leaves a gap
// round the top or round the top right: no angle has to be worked out.
//   across, down — from the middle
//   step         — the middle of the gap, in eighths of a turn clockwise from the top
bool in_gap(int32_t across, int32_t down, uint8_t step) {
    for (uint8_t quarter = 0; quarter < step / 2; ++quarter) {
        const int32_t turned = -across;
        across = down;
        down = turned;
    }
    if (step % 2 != 0) {
        return across > 0 && down < 0;
    }
    return across < -down && -across < -down;
}

// draw_arc
// Distances are doubled, so the middle of an even size is a whole number too.
//   x, y — the top left of the square
//   size — its width and height
//   step — where the gap is, in eighths of a turn clockwise from the top
void draw_arc(U8G2& display, int16_t x, int16_t y, int16_t size, uint8_t step) {
    const int32_t outside = static_cast<int32_t>(size) * size;
    const int32_t hole = size - 2 * (size < 12 ? 1 : (size + 4) / 8);
    for (int16_t row = 0; row < size; ++row) {
        const int32_t down = 2 * row - size + 1;
        int16_t start = -1;  // Where the run of pixels being gathered began, or -1.
        for (int16_t column = 0; column <= size; ++column) {
            const int32_t across = 2 * column - size + 1;
            const int32_t squared = across * across + down * down;
            const bool lit = column < size && squared <= outside && squared > hole * hole && !in_gap(across, down, step);
            if (lit && start < 0) {
                start = column;
            } else if (!lit && start >= 0) {
                u8g2gl_draw_hline(display, static_cast<int16_t>(x + start), static_cast<int16_t>(y + row),
                                  static_cast<int16_t>(column - start));
                start = -1;
            }
        }
    }
}

}  // namespace

const u8g2gl_spinner_type u8g2gl_spinner_arc = {&draw_arc};
