/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_range.h
 *
 * Purpose: The whole numbers a control can take: lowest, highest and the step
 *          between them. A range never changes while the program runs, so it is
 *          a constant in flash and a control holds only a pointer to it.
 *          Controls with the same range share one constant.
 *
 * Description: The range type, the constant for any three numbers, and what an
 *              element asks of its range
 *
 * Exported Types:
 * - u8g2gl_range: Lowest value, highest value and step
 *
 * Exported Constants:
 * - u8g2gl_range_of<>: The one constant for a lowest, a highest and a step
 *
 * Exported Functions:
 * - u8g2gl_range_clamp(): The nearest value inside a range
 * - u8g2gl_range_step():  The next value up or down
 * - u8g2gl_range_share(): How far through the range a value is
 */
#ifndef U8G2GL_RANGE_H
#define U8G2GL_RANGE_H

#include <cstdint>

/**
 * @brief The whole numbers a control can take.
 *
 * `min_value` is to be below `max_value`, and `step` above 0. The generator
 * refuses a design that breaks this; with a range that does, a control stays
 * at one value.
 */
struct u8g2gl_range {
    int32_t min_value;  ///< The lowest value
    int32_t max_value;  ///< The highest value
    int32_t step;       ///< How far one step goes, counted from the lowest
};

/**
 * @brief The constant for one range, e.g. `u8g2gl_range_of<0, 10>::value`.
 *
 * Every use of the same three numbers, in any file, is the same constant, so
 * controls with equal ranges share its 12 bytes of flash.
 *
 * A class with one static member, because C++11 has no variable templates. The
 * definition below is what gives `value` an address before C++17.
 */
template <int32_t Min, int32_t Max, int32_t Step = 1>
struct u8g2gl_range_of {
    static constexpr u8g2gl_range value = {Min, Max, Step};
};
template <int32_t Min, int32_t Max, int32_t Step>
constexpr u8g2gl_range u8g2gl_range_of<Min, Max, Step>::value;

/**
 * @brief The value nearest to @p value that is inside @p range.
 * @param range The range.
 * @param value Any value.
 */
int32_t u8g2gl_range_clamp(const u8g2gl_range& range, int32_t value);

/**
 * @brief One step up or down.
 *
 * Steps count from the lowest value, and the last one stops at the highest
 * even if it is short. A value between two steps goes to the next one in that
 * direction. One outside the range counts as the end it is nearest to.
 *
 * @param range The range.
 * @param value The value now.
 * @param up    true for one step up, false for one down.
 * @return The new value, always inside the range; the same end when there is
 *         no further to go.
 */
int32_t u8g2gl_range_step(const u8g2gl_range& range, int32_t value, bool up);

/**
 * @brief How far through the range a value is, as a share of a whole: the
 *        pixels a thumb moves, or the degrees a needle turns.
 *
 * Rounded to the nearest. Integer arithmetic, with no 64-bit division: a range
 * wider than 65535 is worked out to the nearest 65535th of itself.
 *
 * @param range The range.
 * @param value Any value; one outside the range counts as the nearest end.
 * @param whole What the highest value gives, 0 to 32767. The lowest gives 0.
 * @return The share, 0 to @p whole; 0 for a range with nothing in it.
 */
int32_t u8g2gl_range_share(const u8g2gl_range& range, int32_t value, int32_t whole);

#endif // U8G2GL_RANGE_H
