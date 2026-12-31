/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw_color.h
 *
 * Purpose: Draws a shape in a colour of its own and leaves the display's draw
 *          colour as it was. A drawing element has no object and no style, so
 *          its `draw_color` reaches the display as one of these guards around
 *          its u8g2gl_draw_* call.
 *
 *          There are two because inverting is not only a colour. U8G2 draws
 *          some pixels of a curve twice: a circle's four quarters share their
 *          ends, and the rows of a disc overlap. Lighting or clearing a pixel
 *          twice does no harm, but inverting it twice puts it back, so U8G2's
 *          own circle has gaps in colour 2. u8g2gl_invert_scope flips each
 *          pixel once, whatever the shape inside it draws.
 *
 *          The two are separate classes so that a design which inverts only
 *          boxes and lines, or nothing, links none of the second.
 *
 * Description: Two scope guards: one that sets the draw colour, and one that
 *              inverts the exact pixels a shape covers.
 *
 * Exported Classes:
 * - u8g2gl_color_scope:  Draw in one colour, then put the old one back
 * - u8g2gl_invert_scope: Invert each pixel a shape covers, exactly once; next()
 */
#ifndef U8G2GL_DRAW_COLOR_H
#define U8G2GL_DRAW_COLOR_H

#include "core/u8g2gl_types.h"
#include <cstdint>

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

/**
 * @brief Sets the draw colour, and restores the one it found when it goes out
 *        of scope.
 *
 * Right for every shape in colours 0 and 1, and in xor for a shape that never
 * draws a pixel twice: a box or frame with square corners, a line, a pixel and
 * a filled triangle. For any other shape in xor, use u8g2gl_invert_scope.
 *
 * @code
 * {
 *     const u8g2gl_color_scope color(display, U8G2GL_COLOR_0);
 *     u8g2gl_draw_circle(display, 20, 20, 8, true);
 * }
 * @endcode
 */
class u8g2gl_color_scope {
public:
    /**
     * @brief Draw in @p color until the end of the scope.
     *
     * @param display U8G2 display context, which must outlive the scope.
     * @param color   The colour to draw in.
     */
    u8g2gl_color_scope(U8G2& display, u8g2gl_color_t color)
        : display_(display), saved_(display.getDrawColor()) {
        display_.setDrawColor(static_cast<uint8_t>(color));
    }
    ~u8g2gl_color_scope() { display_.setDrawColor(saved_); }

    u8g2gl_color_scope(const u8g2gl_color_scope&) = delete;
    u8g2gl_color_scope& operator=(const u8g2gl_color_scope&) = delete;

private:
    U8G2& display_;
    uint8_t saved_;
};

/**
 * @brief Inverts exactly the pixels a shape would light in colour 1, each of
 *        them once.
 *
 * The body of the loop draws the shape and nothing else. It runs several times,
 * and must draw the same thing each time: first to find the area the shape
 * covers, then once for each 64 by 8 pixel tile of that area. Nothing it draws
 * reaches the display's buffer. The guard notes which pixels were drawn, and
 * inverts them itself between one run and the next.
 *
 * @code
 * for (u8g2gl_invert_scope invert(display); invert.next();) {
 *     u8g2gl_draw_circle(display, 20, 20, 8, true);
 * }
 * @endcode
 *
 * It works at the last step of U8G2's drawing, after clipping and rotation, so
 * every shape, rotation and clip window is handled alike. While the scope is
 * open the display must not be cleared, sent or drawn on by anything else.
 *
 * It costs about 100 bytes of stack while it is open, and no other RAM.
 */
class u8g2gl_invert_scope {
public:
    /** @brief Start inverting on @p display, which must outlive the scope. */
    explicit u8g2gl_invert_scope(U8G2& display);
    ~u8g2gl_invert_scope();

    u8g2gl_invert_scope(const u8g2gl_invert_scope&) = delete;
    u8g2gl_invert_scope& operator=(const u8g2gl_invert_scope&) = delete;

    /** @brief Whether to run the body of the loop, first or again. */
    bool next();

private:
    // A tile of pixels: one byte per column, its lowest bit the top row.
    static constexpr int16_t TILE_WIDTH = 64;
    static constexpr int16_t TILE_HEIGHT = 8;

    // u8g2gl_invert_scope::capture
    // Stands in for U8G2's own lowest drawing step, and notes the run of pixels
    // instead of drawing it. The arguments are that step's.
    static void capture(u8g2_t* u8g2, u8g2_uint_t x, u8g2_uint_t y, u8g2_uint_t len, uint8_t dir);

    // u8g2gl_invert_scope::flush
    // Inverts the pixels noted in the current tile, and empties it.
    void flush();

    u8g2_t* u8g2_;
    u8g2_draw_ll_hvline_cb saved_draw_;  // U8G2's own lowest drawing step
    uint8_t* saved_buffer_;
    int16_t left_ = INT16_MAX;  // the area covered: first and last column and row
    int16_t top_ = INT16_MAX;
    int16_t right_ = -1;
    int16_t bottom_ = -1;
    int16_t tile_x_ = 0;        // the current tile's top left pixel
    int16_t tile_y_ = -1;       // below 0 while the area is being found
    uint8_t saved_color_;
    bool started_ = false;
    uint8_t tile_[TILE_WIDTH] = {};
};

#endif  // U8G2GL_DRAW_COLOR_H
