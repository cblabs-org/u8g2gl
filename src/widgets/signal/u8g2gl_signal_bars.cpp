/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/signal/u8g2gl_signal_bars.cpp
 *
 * Purpose: A signal as four bars, in a file of its own so that firmware with
 *          none does not hold it.
 *
 * Description: The drawing, and the constant that names it
 *
 * Implements:
 * - draw_bars(): The drawing
 * - u8g2gl_signal_bars: Four bars, each taller than the last
 */
#include "widgets/signal/u8g2gl_signal.h"
#include "draw/u8g2gl_draw.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// draw_bars
// The first bar is two fifths of the height, so that it is never taken for a
// foot. A cross for not known goes where the short bars leave room.
//   level — how many are lit, or -1
void draw_bars(U8G2& display, int16_t x, int16_t y, int16_t width, int16_t height, int8_t level) {
    const int16_t gap = width < 20 ? 1 : 2;
    const int16_t bar = static_cast<int16_t>((width - 3 * gap) / 4);
    const int16_t foot = height < 14 ? 1 : 2;
    if (bar < 1) {
        return;
    }
    for (int16_t i = 0; i < 4; ++i) {
        const int16_t tall = i < level ? static_cast<int16_t>((height * (i + 2) + 2) / 5) : foot;
        u8g2gl_draw_square_box(display, static_cast<int16_t>(x + i * (bar + gap)),
                               static_cast<int16_t>(y + height - tall), bar, tall, true);
    }
    if (level < 0) {
        const int16_t half = static_cast<int16_t>((width < height ? width : height) / 2);
        u8g2gl_signal_cross(display, x, y, half);
    }
}

}  // namespace

const u8g2gl_signal_type u8g2gl_signal_bars = {&draw_bars};
