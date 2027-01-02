/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinner/u8g2gl_spinner_dots.cpp
 *
 * Purpose: Draws the spinner that is a ring of dots. In a file of its own, so a
 *          design without one links none of this.
 *
 * Description: Eight dots on a circle, each a disc, the leading one largest
 *
 * Implements:
 * - kAcross:             How far across each eighth of a turn is
 * - draw_disc():         One dot, each pixel once
 * - draw_dots():         The ring at one step
 * - u8g2gl_spinner_dots: The kind that names draw_dots()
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

// How far right of the middle each eighth of a turn is, clockwise from the
// top, in 256ths of the radius. How far up is the same, two eighths on.
constexpr int16_t kAcross[U8G2GL_SPINNER_STEPS] = {0, 181, 256, 181, 0, -181, -256, -181};

// draw_disc
// Rows of a circle. Distances are doubled, so the middle of an even size is a
// whole number too.
//   x, y — the top left of its square
//   size — across, at least 1
void draw_disc(U8G2& display, int16_t x, int16_t y, int16_t size) {
    for (int16_t row = 0; row < size; ++row) {
        const int32_t down = 2 * row - size + 1;
        int16_t inset = 0;
        for (int32_t across = size - 1; across * across + down * down > static_cast<int32_t>(size) * size; across -= 2) {
            ++inset;
        }
        u8g2gl_draw_hline(display, static_cast<int16_t>(x + inset), static_cast<int16_t>(y + row),
                          static_cast<int16_t>(size - 2 * inset));
    }
}

// draw_dots
//   x, y — the top left of the square
//   size — its width and height
//   step — where the largest dot is, in eighths of a turn clockwise from the top
void draw_dots(U8G2& display, int16_t x, int16_t y, int16_t size, uint8_t step) {
    const int16_t largest = static_cast<int16_t>(size / 4);
    const int16_t reach = static_cast<int16_t>(size - largest);  // Twice the radius of the ring of middles.
    for (uint8_t behind = 0; behind < U8G2GL_SPINNER_STEPS; ++behind) {
        const uint8_t at = static_cast<uint8_t>((step + U8G2GL_SPINNER_STEPS - behind) % U8G2GL_SPINNER_STEPS);
        int16_t dot = static_cast<int16_t>(largest - behind * largest / 5);
        if (dot < 1) {
            dot = 1;
        }
        // From the square's edge to the dot's, and never below 0: rounded to the nearest pixel.
        const int32_t right = (256 + kAcross[at]) * static_cast<int32_t>(reach) / 256 + largest - dot;
        const int32_t down = (256 - kAcross[(at + 2) % U8G2GL_SPINNER_STEPS]) * static_cast<int32_t>(reach) / 256 + largest - dot;
        draw_disc(display, static_cast<int16_t>(x + (right + 1) / 2), static_cast<int16_t>(y + (down + 1) / 2), dot);
    }
}

}  // namespace

const u8g2gl_spinner_type u8g2gl_spinner_dots = {&draw_dots};
