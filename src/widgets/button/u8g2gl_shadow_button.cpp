/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/button/u8g2gl_shadow_button.cpp
 *
 * Purpose: Implements the button that casts a shadow. U8G2 has one of its own
 *          (u8g2_DrawButtonFrame()), with square corners only and a frame drawn
 *          around the text rather than in a box, so this draws its own.
 *
 *          The shadow is the button's shape moved right and down, less the
 *          button and a gap of one pixel all round it. It is drawn a row at a
 *          time, each pixel once, so it needs nothing behind the button erased
 *          and comes out right in xor.
 *
 * Description: Implementation of set_shadow, get_shadow and render, and of the
 *              row arithmetic of a box with rounded corners.
 *
 * Implements:
 * - u8g2gl_shadow_button: set_shadow(), get_shadow()
 * - u8g2gl_shadow_button: render() [u8g2gl_obj]
 * - File-local: corner_reach(), row_of(), draw_row()
 */
#include "widgets/button/u8g2gl_shadow_button.h"
#include "core/u8g2gl_coord.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// span
// The lit columns of one row, both ends included. Empty when last < first.
struct span {
    int32_t first;
    int32_t last;
};

// corner_reach
// How far a circle of U8G2's reaches sideways, `dy` rows from its centre: its
// own midpoint steps (u8g2_draw_circle()), so the shadow's edge and the gap
// follow the very pixels the button's corner is drawn with.
//   radius — the corner's radius
//   dy     — rows above or below the centre, 0 to radius
int32_t corner_reach(int32_t radius, int32_t dy) {
    int32_t f = 1 - radius;
    int32_t step_x = 1;
    int32_t step_y = -2 * radius;
    int32_t x = 0;
    int32_t y = radius;
    int32_t reach = 0;
    for (;;) {
        // Each step lights (x, y) and its mirror (y, x).
        if (y == dy && x > reach) {
            reach = x;
        }
        if (x == dy && y > reach) {
            reach = y;
        }
        if (x >= y) {
            return reach;
        }
        if (f >= 0) {
            --y;
            step_y += 2;
            f += step_y;
        }
        ++x;
        step_x += 2;
        f += step_x;
    }
}

// row_of
// The columns a box with rounded corners covers on one row, from its own left
// edge; empty above and below it.
//   width, height — the box
//   radius        — its corners', no more than half the shorter side
//   row           — from its top, and may be outside it
span row_of(int32_t width, int32_t height, int32_t radius, int32_t row) {
    if (row < 0 || row >= height) {
        return {0, -1};
    }
    const int32_t from_edge = row < height - 1 - row ? row : height - 1 - row;
    int32_t inset = 0;
    // The corners' centres are one pixel apart, and so overlap by a column or
    // a row, when the box is exactly two radii across: hence both bounds.
    if (from_edge < radius && !(from_edge == radius - 1 && height == 2 * radius)) {
        inset = radius - corner_reach(radius, radius - from_edge);
        if (2 * inset >= width) {
            inset = (width - 1) / 2;
        }
    }
    return {inset, width - 1 - inset};
}

// draw_row
// One horizontal run, when it has any length.
void draw_row(U8G2& display, int32_t first, int32_t last, int32_t y) {
    if (last >= first) {
        display.drawHLine(u8g2gl_coord_pos(first), u8g2gl_coord_pos(y),
                          static_cast<u8g2_uint_t>(last - first + 1));
    }
}

}  // namespace

// u8g2gl_shadow_button
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_shadow_button::u8g2gl_shadow_button() = default;

// u8g2gl_shadow_button::set_shadow
//   pixels — thickness; 0 for none
void u8g2gl_shadow_button::set_shadow(uint8_t pixels) {
    shadow_ = pixels;
    mark_dirty();
}

// u8g2gl_shadow_button::get_shadow
uint8_t u8g2gl_shadow_button::get_shadow() const {
    return shadow_;
}

// u8g2gl_shadow_button::render
// The shadow, then the button in what is left of the box.
//   display — U8G2 display driver instance
void u8g2gl_shadow_button::render(U8G2& display) {
    // --- Step 1: No shadow, or no room for one ---
    const int16_t offset = static_cast<int16_t>(shadow_ + 1);  // the gap, then the shadow
    if (shadow_ == 0 || offset >= w_ || offset >= h_) {
        u8g2gl_button::render(display);
        return;
    }
    const int16_t width = static_cast<int16_t>(w_ - offset);
    const int16_t height = static_cast<int16_t>(h_ - offset);

    // --- Step 2: The shadow, row by row down the whole box ---
    const u8g2gl_style style = get_resolved_style();
    const int32_t radius = u8g2gl_coord_corner_radius(style.get_radius(), width, height);
    display.setDrawColor(static_cast<uint8_t>(style.draw_color));
    for (int32_t row = 0; row < h_; ++row) {
        // The button's shape, moved right and down.
        const span shade = row_of(width, height, radius, row - offset);
        const int32_t first = shade.first + offset;
        const int32_t last = shade.last + offset;

        // What to keep clear: the button's own pixels on this row and the two
        // beside it, and a pixel either side of those.
        int32_t clear_first = w_;
        int32_t clear_last = -1;
        for (int32_t near = row - 1; near <= row + 1; ++near) {
            const span face = row_of(width, height, radius, near);
            if (face.last >= face.first) {
                clear_first = face.first - 1 < clear_first ? face.first - 1 : clear_first;
                clear_last = face.last + 1 > clear_last ? face.last + 1 : clear_last;
            }
        }

        const int32_t y = y_ + row;
        if (clear_last < 0) {
            draw_row(display, x_ + first, x_ + last, y);  // below the button
        } else {
            draw_row(display, x_ + first, x_ + (last < clear_first ? last : clear_first - 1), y);
            draw_row(display, x_ + (first > clear_last ? first : clear_last + 1), x_ + last, y);
        }
    }

    // --- Step 3: The button, in the space the shadow leaves ---
    // The size is put back below. Nothing sees it in between: render() is not
    // reentrant, and the setters that report a change are not used.
    const int16_t full_width = w_;
    const int16_t full_height = h_;
    w_ = width;
    h_ = height;
    u8g2gl_button::render(display);
    w_ = full_width;
    h_ = full_height;
}
