/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_turn.h
 *
 * Purpose: Text turned by a quarter, a half or three quarters of a circle, and
 *          text at twice its size, for the elements that offer `rotation` and
 *          `scale`: u8g2gl_turned_label, u8g2gl_turned_scroll_label and
 *          u8g2gl_turned_glyph.
 *
 * Description: An element draws its text level and at its own size, and
 *              u8g2gl_turn_scope moves each finished line of pixels to where
 *              it belongs on the screen. So turned text is the level text's
 *              pixels, turned, and double-size text has each pixel drawn as
 *              four, whatever the font, the font mode or the draw colour.
 *
 *              U8G2's own two ways are not used. Its font direction cannot
 *              change the size, and may be compiled out; its double-size glyphs
 *              (drawGlyphX2()) ignore the direction and keep each glyph's
 *              offset at the normal size, so a letter with a descender sits too
 *              high.
 *
 * Exported Constants:
 * - U8G2GL_TURN_ORIGIN: Where a box's corner is in the coordinates text is drawn in
 *
 * Exported Classes:
 * - u8g2gl_turn: How far text is turned, and how large it is drawn.
 *     - set_rotation(), get_rotation(): Degrees clockwise
 *     - set_scale(), get_scale():       1, or 2 for twice the size
 *     - is_plain():                     Neither turned nor enlarged
 *     - is_upright():                   Whether the text runs up or down
 *     - along(), across():              A box's extents, as its text sees them
 * - u8g2gl_turn_place: The box, and where in it the text goes.
 * - u8g2gl_turn_scope: Draws what is drawn while it lives turned, in a box.
 *     - x(), y(): Where to draw the text
 */
#ifndef U8G2GL_TURN_H
#define U8G2GL_TURN_H

#include <cstdint>
#include "core/u8g2gl_coord.h"

/**
 * @brief The coordinate, on both axes, of the corner of the box where its text
 *        starts.
 *
 * One and not zero, because U8G2 clips at zero: text at twice its size may start
 * half a doubled pixel before the box.
 */
static constexpr int16_t U8G2GL_TURN_ORIGIN = 1;

/** @brief How far an element's text is turned, and how large it is drawn. Two bytes. */
class u8g2gl_turn {
public:
    /**
     * @brief Turn the text clockwise.
     * @param degrees 0, 90, 180 or 270. Anything else counts as the multiple of
     *                90 below it.
     */
    void set_rotation(int16_t degrees) {
        quarters_ = static_cast<uint8_t>((degrees >= 0 ? degrees / 90 : 3 - (-degrees - 1) / 90 % 4) % 4);
    }

    /** @brief Degrees clockwise: 0, 90, 180 or 270. */
    int16_t get_rotation() const { return static_cast<int16_t>(quarters_ * 90); }

    /**
     * @brief Draw the text at its own size, or at twice it.
     * @param scale 2 for twice the size; anything else is the font's own size.
     */
    void set_scale(uint8_t scale) { scale_ = scale == 2 ? 2 : 1; }

    /** @brief 1, or 2 for twice the size. */
    uint8_t get_scale() const { return scale_; }

    /** @brief True for level text at its own size. */
    bool is_plain() const { return quarters_ == 0 && scale_ == 1; }

    /** @brief True when the text runs up or down the screen. */
    bool is_upright() const { return (quarters_ & 1) != 0; }

    /** @brief A box's extent in the direction its text runs, in screen pixels. */
    int16_t along(int16_t w, int16_t h) const { return is_upright() ? h : w; }

    /** @brief A box's extent from the top of its text to the bottom, in screen pixels. */
    int16_t across(int16_t w, int16_t h) const { return is_upright() ? w : h; }

private:
    uint8_t quarters_ = 0;  ///< Quarter turns clockwise, 0 to 3
    uint8_t scale_ = 1;     ///< 1 or 2
};

/** @brief A box on the screen, and where in it a text starts. */
struct u8g2gl_turn_place {
    int16_t x;       ///< The box's left edge
    int16_t y;       ///< Its top edge
    int16_t along;   ///< Its extent in the direction the text runs
    int16_t across;  ///< Its extent from the top of the text to the bottom
    int start;       ///< Screen pixels from where the text's direction enters the box to the text's origin
    int top;         ///< Screen pixels from the text's side of the box to the top of its glyph box
};

/**
 * @brief While one lives, whatever is drawn is turned and enlarged into a box.
 *
 * Draw level, at the font's own size, with the text's origin at x(), y(). The
 * clip window in force still applies, and nothing is drawn outside the box. U8G2
 * is as it was once the scope ends. Do not change the clip window, or send the
 * buffer, while one lives.
 */
class u8g2gl_turn_scope {
public:
    /**
     * @param display The display.
     * @param turn    How far to turn, and how large to draw.
     * @param place   The box and the text's place in it.
     */
    u8g2gl_turn_scope(U8G2& display, const u8g2gl_turn& turn, const u8g2gl_turn_place& place);
    ~u8g2gl_turn_scope();

    u8g2gl_turn_scope(const u8g2gl_turn_scope&) = delete;
    u8g2gl_turn_scope& operator=(const u8g2gl_turn_scope&) = delete;

    /** @brief Where to draw the text's origin. May be negative. */
    int16_t x() const { return x_; }

    /** @brief Where to draw the top of the text's glyph box. May be negative. */
    int16_t y() const { return y_; }

private:
    // u8g2gl_turn_scope::draw_line
    // What U8G2 calls with each line, already cut to the window the constructor
    // set, in place of its own callback.
    static void draw_line(u8g2_t* u8g2, u8g2_uint_t x, u8g2_uint_t y, u8g2_uint_t len, uint8_t dir);

    // u8g2gl_turn_scope::window
    // One axis of the visible part of the box, in the coordinates drawn in.
    //   from, to — the visible part, in screen pixels from the box's corner
    //   extent   — the box's extent on this axis
    //   shift    — the text's half-pixel shift on it
    void window(int from, int to, int extent, int shift, u8g2_uint_t& low, u8g2_uint_t& high) const;

    // First, so the address U8G2 holds as its callbacks is the scope's own.
    u8g2_cb_t callbacks_;
    u8g2_t* u8g2_;
    const u8g2_cb_t* saved_callbacks_;
    u8g2_uint_t left_, right_, top_, bottom_;  ///< U8G2's window before, far edges excluded
    u8g2gl_turn turn_;
    int16_t box_x_, box_y_, along_, across_;
    int16_t x_, y_;
    uint8_t shift_x_, shift_y_;  ///< Screen pixels, 0 or 1, that x_ and y_ fall short by
};

#endif // U8G2GL_TURN_H
