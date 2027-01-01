/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_turned_scroll_label.h
 *
 * Purpose: A label whose text scrolls and is turned, drawn at twice its size,
 *          or both: what u8g2gl_turned_label is to u8g2gl_label.
 *
 *          The element is still `<u8g2gl_label>`: the label's manifest names
 *          this class for one that writes `rotation` or `scale`, and the
 *          generator constructs it. Hand-written code that wants one declares it.
 *
 * Description: Declaration of u8g2gl_turned_scroll_label. The label's width and height
 *              are its box as seen on the screen. Everything else follows the
 *              text: `align` is along it, `valign` from its top to its bottom,
 *              and it overflows when it is longer than the box is in the
 *              direction it runs.
 *
 * Exported Classes:
 * - u8g2gl_turned_scroll_label: inheriting from u8g2gl_scroll_label.
 *
 *     Appearance:
 *     - set_rotation(), get_rotation(): Degrees clockwise: 0, 90, 180 or 270
 *     - set_scale(), get_scale():       1, or 2 for twice the size
 *
 *     Lifecycle (overrides):
 *     - tick(): Advance the marquee along the text [u8g2gl_obj]
 */
#ifndef U8G2GL_TURNED_SCROLL_LABEL_H
#define U8G2GL_TURNED_SCROLL_LABEL_H

#include <cstdint>
#include "draw/u8g2gl_turn.h"
#include "widgets/label/u8g2gl_scroll_label.h"

// Forward declaration of U8G2 display class
class U8G2;

// In the editor build this is u8g2gl_turned_label's definition, and
// u8g2gl_turned_scroll_label is derived from it at the end of the file: see
// u8g2gl_turned_label.h.
#ifdef U8G2GL_EDITOR
#define u8g2gl_turned_scroll_label u8g2gl_turned_label
#endif

/**
 * @brief A u8g2gl_scroll_label whose text may be turned or enlarged.
 *
 * Starts level and at its own size, and then draws exactly as a
 * u8g2gl_scroll_label does.
 */
class u8g2gl_turned_scroll_label : public u8g2gl_scroll_label {
public:
    /** @brief Default constructor; neither turned nor enlarged. */
    u8g2gl_turned_scroll_label();

    /**
     * @brief Turn the text clockwise about its box.
     *
     * At 90 the text runs down the screen, its tops to the right; at 270 it
     * runs up.
     *
     * @param degrees 0, 90, 180 or 270. Anything else counts as the multiple of
     *                90 below it.
     */
    void set_rotation(int16_t degrees);

    /** @brief Degrees clockwise: 0, 90, 180 or 270. */
    int16_t get_rotation() const;

    /**
     * @brief Draw the text at its font's own size, or each pixel as four.
     * @param scale 2 for twice the size; anything else is the font's own.
     */
    void set_scale(uint8_t scale);

    /** @brief 1, or 2 for twice the size. */
    uint8_t get_scale() const;

    /**
     * @brief As u8g2gl_scroll_label's, along the text. The speed is in screen
     *        pixels at either size, one at a time.
     */
    uint32_t tick(uint32_t now_ms) override;

protected:
    /** @brief Measures against the box's extent in the direction the text runs. */
    bool measure(U8G2& display, const char* text) override;

    /** @brief Places the text in its box, and draws it turned. */
    void draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) override;

private:
    u8g2gl_turn turn_;  ///< How far, and how large
};

#ifdef U8G2GL_EDITOR
#undef u8g2gl_turned_scroll_label

/** @brief The class the editor builds every label as. It adds nothing. */
class u8g2gl_turned_scroll_label : public u8g2gl_turned_label {};
#endif

#endif // U8G2GL_TURNED_SCROLL_LABEL_H
