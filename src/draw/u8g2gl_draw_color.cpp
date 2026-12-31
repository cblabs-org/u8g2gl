/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw_color.cpp
 *
 * Purpose: Inverts a shape's pixels once each, which U8G2's own colour 2 does
 *          not do for curves. It is here, apart from u8g2gl_draw.cpp, so that a
 *          design which inverts no curve links none of it.
 *
 *          Rather than draw each curve again our own way, it lets U8G2 draw it
 *          and watches which pixels that sets. Everything U8G2 draws ends in one
 *          call through a function pointer, `ll_hvline`, holding a run of pixels
 *          that is already clipped and rotated. Replacing that pointer for a
 *          moment is enough to see every pixel, so the result is colour 1's
 *          picture by construction, for any shape, and stays so if U8G2 changes
 *          how it draws one.
 *
 * Description: The capture step, and the loop that finds the shape's area and
 *              then inverts it one tile at a time.
 *
 * Implements:
 * - u8g2gl_invert_scope: constructor, destructor, next()
 * - u8g2gl_invert_scope: capture(), flush()
 */
#include "draw/u8g2gl_draw_color.h"

#include <cstring>

// u8g2gl_invert_scope
// Notes what it will replace. Nothing changes on the display until next().
u8g2gl_invert_scope::u8g2gl_invert_scope(U8G2& display)
    : u8g2_(display.getU8g2()),
      saved_draw_(u8g2_->ll_hvline),
      saved_buffer_(u8g2_->tile_buf_ptr),
      saved_color_(u8g2_->draw_color) {}

// ~u8g2gl_invert_scope
// Puts everything back, for a loop left early as well as one that finished.
u8g2gl_invert_scope::~u8g2gl_invert_scope() {
    u8g2_->ll_hvline = saved_draw_;
    u8g2_->tile_buf_ptr = saved_buffer_;
    u8g2_->draw_color = saved_color_;
}

// u8g2gl_invert_scope::next
// Called before each run of the body, and once after the last. The first run
// finds the area the shape covers; each later one fills one tile of it.
bool u8g2gl_invert_scope::next() {
    // --- Step 1: Before the first run, start watching ---
    if (!started_) {
        started_ = true;
        u8g2_->ll_hvline = capture;
        // The step takes no argument of ours, so the guard travels in the
        // buffer pointer, which nothing else reads until U8G2 draws again.
        u8g2_->tile_buf_ptr = static_cast<uint8_t*>(static_cast<void*>(this));
        return true;
    }

    // --- Step 2: Move on to the next tile ---
    if (tile_y_ < 0) {
        tile_x_ = left_;
        tile_y_ = top_;
    } else {
        flush();
        tile_x_ = static_cast<int16_t>(tile_x_ + TILE_WIDTH);
        if (tile_x_ > right_) {
            tile_x_ = left_;
            tile_y_ = static_cast<int16_t>(tile_y_ + TILE_HEIGHT);
        }
    }

    // --- Step 3: Stop below the area, or at once when nothing was drawn ---
    return tile_y_ <= bottom_;
}

// u8g2gl_invert_scope::capture
// U8G2 has clipped the run to the display, so it fits int16_t and starts at 0
// or more.
void u8g2gl_invert_scope::capture(u8g2_t* u8g2, u8g2_uint_t x, u8g2_uint_t y, u8g2_uint_t len, uint8_t dir) {
    u8g2gl_invert_scope& self = *static_cast<u8g2gl_invert_scope*>(static_cast<void*>(u8g2->tile_buf_ptr));
    int16_t x0 = static_cast<int16_t>(x);
    int16_t y0 = static_cast<int16_t>(y);
    int16_t x1 = static_cast<int16_t>(dir == 0 ? x0 + len - 1 : x0);
    int16_t y1 = static_cast<int16_t>(dir == 0 ? y0 : y0 + len - 1);

    // --- Step 1: On the first run, only widen the area ---
    if (self.tile_y_ < 0) {
        if (x0 < self.left_) { self.left_ = x0; }
        if (y0 < self.top_) { self.top_ = y0; }
        if (x1 > self.right_) { self.right_ = x1; }
        if (y1 > self.bottom_) { self.bottom_ = y1; }
        return;
    }

    // --- Step 2: Clip the run to the tile ---
    x0 = static_cast<int16_t>(x0 - self.tile_x_);
    x1 = static_cast<int16_t>(x1 - self.tile_x_);
    y0 = static_cast<int16_t>(y0 - self.tile_y_);
    y1 = static_cast<int16_t>(y1 - self.tile_y_);
    if (x0 < 0) { x0 = 0; }
    if (y0 < 0) { y0 = 0; }
    if (x1 >= TILE_WIDTH) { x1 = TILE_WIDTH - 1; }
    if (y1 >= TILE_HEIGHT) { y1 = TILE_HEIGHT - 1; }
    if (y0 > y1) {
        return;
    }

    // --- Step 3: Note it; a pixel noted twice is still noted once ---
    const uint8_t rows = static_cast<uint8_t>((0xFF >> (TILE_HEIGHT - 1 - (y1 - y0))) << y0);
    for (; x0 <= x1; ++x0) {
        self.tile_[x0] |= rows;
    }
}

// u8g2gl_invert_scope::flush
// Hands each unbroken run of rows in a column back to U8G2's own step, which
// knows how the display's buffer is laid out.
void u8g2gl_invert_scope::flush() {
    u8g2_->tile_buf_ptr = saved_buffer_;
    u8g2_->draw_color = U8G2GL_COLOR_XOR;
    for (int16_t column = 0; column < TILE_WIDTH; ++column) {
        uint8_t rows = tile_[column];
        u8g2_uint_t y = static_cast<u8g2_uint_t>(tile_y_);
        while (rows != 0) {
            u8g2_uint_t len = 0;
            while ((rows & 1) == 0) {
                rows = static_cast<uint8_t>(rows >> 1);
                ++y;
            }
            while ((rows & 1) != 0) {
                rows = static_cast<uint8_t>(rows >> 1);
                ++len;
            }
            saved_draw_(u8g2_, static_cast<u8g2_uint_t>(tile_x_ + column), y, len, 1);
            y = static_cast<u8g2_uint_t>(y + len);
        }
    }
    std::memset(tile_, 0, sizeof(tile_));
    u8g2_->tile_buf_ptr = static_cast<uint8_t*>(static_cast<void*>(this));
}
