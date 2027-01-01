/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/glyph/u8g2gl_turned_glyph.h
 *
 * Purpose: A glyph that is turned, drawn at twice its size, or both. A class
 *          of its own so that only a design with one links the turning.
 *
 *          The element is still `<u8g2gl_glyph>`: the glyph's manifest names
 *          this class for one that writes `rotation` or `scale`, and the
 *          generator constructs it. Hand-written code that wants one declares it.
 *
 * Description: Declaration of u8g2gl_turned_glyph. Its width and height are its
 *              box as seen on the screen; `align` and `valign` follow the
 *              glyph, as u8g2gl_turned_label's follow its text. It is no larger
 *              than a u8g2gl_glyph, which has two bytes to spare.
 *
 * Exported Classes:
 * - u8g2gl_turned_glyph: inheriting from u8g2gl_glyph.
 *
 *     Appearance:
 *     - set_rotation(), get_rotation(): Degrees clockwise: 0, 90, 180 or 270
 *     - set_scale(), get_scale():       1, or 2 for twice the size
 *
 *     Lifecycle (overrides):
 *     - render(): Draw the glyph, turned [u8g2gl_obj]
 */
#ifndef U8G2GL_TURNED_GLYPH_H
#define U8G2GL_TURNED_GLYPH_H

#include <cstdint>
#include "draw/u8g2gl_turn.h"
#include "widgets/glyph/u8g2gl_glyph.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A u8g2gl_glyph that may be turned or enlarged.
 *
 * Starts level and at its own size, and then draws exactly as a u8g2gl_glyph
 * does.
 */
class u8g2gl_turned_glyph : public u8g2gl_glyph {
public:
    /** @brief Default constructor; neither turned nor enlarged. */
    u8g2gl_turned_glyph();

    /**
     * @brief Turn the glyph clockwise about its box.
     * @param degrees 0, 90, 180 or 270. Anything else counts as the multiple of
     *                90 below it.
     */
    void set_rotation(int16_t degrees);

    /** @brief Degrees clockwise: 0, 90, 180 or 270. */
    int16_t get_rotation() const;

    /**
     * @brief Draw the glyph at its font's own size, or each pixel as four.
     * @param scale 2 for twice the size; anything else is the font's own.
     */
    void set_scale(uint8_t scale);

    /** @brief 1, or 2 for twice the size. */
    uint8_t get_scale() const;

    /**
     * @brief Draw the glyph, turned and enlarged as set.
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    u8g2gl_turn turn_;  ///< How far, and how large
};

#endif // U8G2GL_TURNED_GLYPH_H
