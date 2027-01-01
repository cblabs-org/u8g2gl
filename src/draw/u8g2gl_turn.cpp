/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_turn.cpp
 *
 * Purpose: Implementation of u8g2gl_turn_scope: where U8G2 is redirected, and
 *          where each line of pixels goes.
 *
 * Description: U8G2 cuts a line to its window, `user_x0` to `user_y1`, and hands
 *              it to `cb->draw_l90`, the step where it turns the whole display.
 *              The scope puts its own callback there, and sets the window to
 *              the visible part of the box as level text sees it. The callback
 *              works out the line's rectangle on the screen and gives it to
 *              the callback that was there, so a display turned in its setup
 *              works too.
 *
 * Implements:
 * File scope:
 * - floor_div(): Division that rounds down for a negative number too
 *
 * - u8g2gl_turn_scope: see the header
 *     - constructor, destructor: Redirect U8G2, and put it back
 *     - window():    One axis of what is visible
 *     - draw_line(): One line of pixels, moved to the screen
 */
#include "draw/u8g2gl_turn.h"

namespace {

// floor_div
// C++ rounds a negative quotient towards zero, which would put text that
// starts before its box a pixel out.
int floor_div(int value, int by) {
    return value >= 0 ? value / by : -((by - 1 - value) / by);
}

}  // namespace

// u8g2gl_turn_scope
// Redirects U8G2's lines, and narrows its window to the box.
u8g2gl_turn_scope::u8g2gl_turn_scope(U8G2& display, const u8g2gl_turn& turn, const u8g2gl_turn_place& place)
    : callbacks_(*display.getU8g2()->cb),
      u8g2_(display.getU8g2()),
      saved_callbacks_(u8g2_->cb),
      left_(u8g2_->user_x0),
      right_(u8g2_->user_x1),
      top_(u8g2_->user_y0),
      bottom_(u8g2_->user_y1),
      turn_(turn),
      box_x_(place.x),
      box_y_(place.y),
      along_(place.along),
      across_(place.across) {
    // --- Step 1: The text's origin, in whole drawn pixels and the screen pixel left over ---
    const int scale = turn.get_scale();
    const int column = floor_div(place.start, scale);
    const int row = floor_div(place.top, scale);
    x_ = static_cast<int16_t>(U8G2GL_TURN_ORIGIN + column);
    y_ = static_cast<int16_t>(U8G2GL_TURN_ORIGIN + row);
    shift_x_ = static_cast<uint8_t>(place.start - column * scale);
    shift_y_ = static_cast<uint8_t>(place.top - row * scale);

    // --- Step 2: The window in force, from the corner the text starts at ---
    const bool upright = turn.is_upright();
    const int width = upright ? across_ : along_;
    const int height = upright ? along_ : across_;
    const int l = left_ - box_x_;
    const int r = right_ - box_x_;
    const int t = top_ - box_y_;
    const int b = bottom_ - box_y_;
    int along_from = l, along_to = r, across_from = t, across_to = b;
    switch (turn.get_rotation()) {
        case 90:
            along_from = t, along_to = b, across_from = width - r, across_to = width - l;
            break;
        case 180:
            along_from = width - r, along_to = width - l, across_from = height - b, across_to = height - t;
            break;
        case 270:
            along_from = height - b, along_to = height - t, across_from = l, across_to = r;
            break;
        default:
            break;
    }
    window(along_from, along_to, along_, shift_x_, u8g2_->user_x0, u8g2_->user_x1);
    window(across_from, across_to, across_, shift_y_, u8g2_->user_y0, u8g2_->user_y1);

    // --- Step 3: Every line comes here from now on ---
    callbacks_.draw_l90 = &u8g2gl_turn_scope::draw_line;
    u8g2_->cb = &callbacks_;
}

// ~u8g2gl_turn_scope
// Puts U8G2's callbacks and window back.
u8g2gl_turn_scope::~u8g2gl_turn_scope() {
    u8g2_->cb = saved_callbacks_;
    u8g2_->user_x0 = left_;
    u8g2_->user_x1 = right_;
    u8g2_->user_y0 = top_;
    u8g2_->user_y1 = bottom_;
}

// u8g2gl_turn_scope::window
// Rounds outwards: draw_line() cuts to the exact pixel, which at twice the size
// may be half of a drawn one.
void u8g2gl_turn_scope::window(int from, int to, int extent, int shift, u8g2_uint_t& low, u8g2_uint_t& high) const {
    from = from > 0 ? from : 0;
    to = to < extent ? to : extent;
    if (from >= to) {
        low = 0;
        high = 0;
        return;
    }
    const int scale = turn_.get_scale();
    low = u8g2gl_coord_clamp(U8G2GL_TURN_ORIGIN + floor_div(from - shift, scale));
    high = u8g2gl_coord_clamp(U8G2GL_TURN_ORIGIN + floor_div(to - shift + scale - 1, scale));
}

// u8g2gl_turn_scope::draw_line
//   x, y — the line's first pixel, where level text put it
//   len  — its length, at least 1
//   dir  — 0 along the text, 1 across it
void u8g2gl_turn_scope::draw_line(u8g2_t* u8g2, u8g2_uint_t x, u8g2_uint_t y, u8g2_uint_t len, uint8_t dir) {
    const u8g2gl_turn_scope& scope = *reinterpret_cast<const u8g2gl_turn_scope*>(u8g2->cb);

    // --- Step 1: Its rectangle from the corner the text starts at, in screen pixels ---
    const int scale = scope.turn_.get_scale();
    const int along = (x - U8G2GL_TURN_ORIGIN) * scale + scope.shift_x_;
    const int across = (y - U8G2GL_TURN_ORIGIN) * scale + scope.shift_y_;
    const int length = (dir == 0 ? len : 1) * scale;
    const int depth = (dir == 0 ? 1 : len) * scale;

    // --- Step 2: The same rectangle on the screen ---
    int left = along;
    int top = across;
    switch (scope.turn_.get_rotation()) {
        case 90:
            left = scope.across_ - across - depth;
            top = along;
            break;
        case 180:
            left = scope.along_ - along - length;
            top = scope.across_ - across - depth;
            break;
        case 270:
            left = across;
            top = scope.along_ - along - length;
            break;
        default:
            break;
    }
    const bool upright = scope.turn_.is_upright();
    left += scope.box_x_;
    top += scope.box_y_;
    int right = left + (upright ? depth : length);
    int bottom = top + (upright ? length : depth);

    // --- Step 3: Cut to the window that was in force, and to the box ---
    const int box_right = scope.box_x_ + (upright ? scope.across_ : scope.along_);
    const int box_bottom = scope.box_y_ + (upright ? scope.along_ : scope.across_);
    const auto larger = [](int a, int b) { return a > b ? a : b; };
    const auto smaller = [](int a, int b) { return a < b ? a : b; };
    left = larger(left, larger(scope.left_, scope.box_x_));
    top = larger(top, larger(scope.top_, scope.box_y_));
    right = smaller(right, smaller(scope.right_, box_right));
    bottom = smaller(bottom, smaller(scope.bottom_, box_bottom));
    const int width = right - left;
    const int height = bottom - top;
    if (width <= 0 || height <= 0) {
        return;
    }

    // --- Step 4: Draw it as its longer lines, each pixel once, so xor works ---
    const auto draw = scope.saved_callbacks_->draw_l90;
    if (width >= height) {
        for (int row = top; row < bottom; row++) {
            draw(u8g2, static_cast<u8g2_uint_t>(left), static_cast<u8g2_uint_t>(row), static_cast<u8g2_uint_t>(width), 0);
        }
    } else {
        for (int column = left; column < right; column++) {
            draw(u8g2, static_cast<u8g2_uint_t>(column), static_cast<u8g2_uint_t>(top), static_cast<u8g2_uint_t>(height), 1);
        }
    }
}
