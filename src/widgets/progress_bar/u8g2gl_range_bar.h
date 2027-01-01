/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/progress_bar/u8g2gl_range_bar.h
 *
 * Purpose: The progress bar for a value that is not a percentage: u8g2gl_progress_bar,
 *          plus a lowest and a highest value. A class of its own so that only a
 *          bar with a range carries the pointer to one.
 *
 *          The element is still `<u8g2gl_progress_bar>`: the bar's manifest
 *          names this class for one that writes `min_value` or `max_value`, and
 *          the generator constructs it. Hand-written code that wants a range
 *          declares one.
 *
 * Description: Declaration of u8g2gl_range_bar: its range, and the value and
 *              binding that go by it.
 *
 * Exported Classes:
 * - u8g2gl_range_bar: A progress bar with a range, inheriting from u8g2gl_progress_bar.
 *     - set_range(), get_range(): The lowest and highest values
 *     - set_value(), bind_value(): The value, in that range
 */
#ifndef U8G2GL_RANGE_BAR_H
#define U8G2GL_RANGE_BAR_H

#include <cstdint>
#include "core/u8g2gl_range.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"

/**
 * @brief A u8g2gl_progress_bar filled by how far through a range a value is.
 *
 * It keeps the percentage, as the bar does, and not the value: get_value() and
 * get_target_value() are still percentages, and so is the text on it. Starts
 * with 0 to 100, and then fills exactly as a u8g2gl_progress_bar does.
 */
class u8g2gl_range_bar : public u8g2gl_progress_bar {
public:
    /** @brief A bar with a range of 0 to 100. */
    u8g2gl_range_bar();

    /**
     * @brief Set the lowest and highest values. The step is not used.
     *
     * Set it before the value: a fill already showing keeps its percentage
     * until the next value.
     *
     * @param range A constant that outlives the bar; name one with u8g2gl_range_of.
     */
    void set_range(const u8g2gl_range& range);

    /** @brief The lowest and highest values. */
    const u8g2gl_range& get_range() const;

    /**
     * @brief Fill the bar as far as a value is through the range.
     *
     * In whole percent, rounded down, so only the highest value is 100. Animates
     * as u8g2gl_progress_bar::set_value() does.
     *
     * @param value Any value; one outside the range counts as the nearest end.
     */
    void set_value(int32_t value);

    /**
     * @brief Follow an int subject's value, in the range.
     *
     * As u8g2gl_progress_bar::bind_value(), which takes a percentage.
     *
     * @param subject Int subject. Must outlive this object.
     * @return false if nothing could be bound.
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

private:
    /**
     * @brief Observer callback for bind_value().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    const u8g2gl_range* range_;  ///< The lowest and highest values, in flash
};

#endif // U8G2GL_RANGE_BAR_H
