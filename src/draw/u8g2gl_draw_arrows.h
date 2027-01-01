/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw_arrows.h
 *
 * Purpose: The two arrows beside the text of a control that is adjusted
 *          (§12.5), the same for the number stepper and the selector.
 *
 * Description: Library-internal; no manifest names it
 *
 * Exported Functions:
 * - u8g2gl_draw_adjust_arrows(): The arrows that can be followed
 */
#ifndef U8G2GL_DRAW_ARROWS_H
#define U8G2GL_DRAW_ARROWS_H

#include <cstdint>

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Library-internal: draw an arrow at each end of a line of text, level
 *        with its capital letters, in the font and draw colour that are set.
 *
 * As tall as a capital letter, but odd, so that the point is on one row, and at
 * least 5 pixels, the smallest with a hole in it.
 *
 * @param display U8G2 display context to draw into.
 * @param left    The column of the left arrow's point.
 * @param right   The column of the right arrow's point.
 * @param text_y  The row the line of text is drawn at.
 * @param down    Whether to draw the left arrow.
 * @param up      Whether to draw the right arrow.
 * @param solid   Filled, for a control being adjusted, or only the edge.
 */
void u8g2gl_draw_adjust_arrows(U8G2& display, int16_t left, int16_t right, int16_t text_y, bool down, bool up,
                               bool solid);

#endif  // U8G2GL_DRAW_ARROWS_H
