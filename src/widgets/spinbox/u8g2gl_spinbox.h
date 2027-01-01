/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinbox/u8g2gl_spinbox.h
 *
 * Purpose: A number stepper: a number between two arrows, for a value chosen
 *          exactly, such as a set temperature. The name is LVGL's. Allocates
 *          nothing ([D-1]) and never animates ([D-15]).
 *
 * Description: The u8g2gl_spinbox class: how its number is written, and its
 *              drawing
 *
 * Exported Classes:
 * - u8g2gl_spinbox: A number between two arrows
 *     - set_format(), get_format():     Text round the number, and its width
 *     - set_decimals(), get_decimals(): Where the decimal point goes
 *     - render(): Draw the number and the arrows [u8g2gl_obj]
 */
#ifndef U8G2GL_SPINBOX_H
#define U8G2GL_SPINBOX_H

#include <cstdint>
#include "widgets/range_control/u8g2gl_range_control.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A number between two arrows, changed one step at a time.
 *
 * The arrows show while it has focus, and are solid while the number is being
 * adjusted (§12.5). The one that points past the end of the range is left out.
 */
class u8g2gl_spinbox : public u8g2gl_range_control {
public:
    /** @brief A stepper at 0 in a range of 0 to 100, written plainly (§13.7). */
    u8g2gl_spinbox();

    /**
     * @brief Set how the number is written. Stores the pointer; copies nothing.
     *
     * One `%d` stands for the number, with any text round it. Between the two
     * may be `+`, to show a plus sign; `0`, to fill with zeros; and a width, the
     * fewest characters. `%%` is a percent sign. No other form is understood:
     * this is not printf(), which it does not link.
     *
     * @param format Null-terminated UTF-8, which must outlive its use, or
     *               nullptr for the number alone.
     */
    void set_format(const char* format);

    /** @brief The pointer set_format() was given, or nullptr. */
    const char* get_format() const;

    /**
     * @brief Set how many digits follow a decimal point. The value stays a
     *        whole number: with 1, a value of 215 is shown as 21.5.
     * @param decimals 0 for no point, to 9.
     */
    void set_decimals(uint8_t decimals);

    /** @brief How many digits follow the point. */
    uint8_t get_decimals() const;

    /**
     * @brief Draw the number in the middle of the box, and an arrow at each
     *        side, `padding` pixels in.
     *
     * Focused, or styled `invert`, and not disabled, the whole element is
     * filled and its content drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    const char* format_ = nullptr;  ///< How the number is written; not owned
    uint8_t decimals_ = 0;          ///< Digits after the point
};

#endif // U8G2GL_SPINBOX_H
