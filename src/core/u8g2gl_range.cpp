/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_range.cpp
 *
 * Purpose: Implements the range a control's value moves in.
 *
 * Description: Clamping and stepping, exact over all 32-bit values
 *
 * Implements:
 * - u8g2gl_range_clamp(): The nearest value inside a range
 * - u8g2gl_range_step():  The next value up or down
 */
#include "core/u8g2gl_range.h"

// u8g2gl_range_clamp
// The lowest is tested last, so a range the wrong way round gives its lowest.
int32_t u8g2gl_range_clamp(const u8g2gl_range& range, int32_t value) {
    if (value > range.max_value) {
        value = range.max_value;
    }
    return value < range.min_value ? range.min_value : value;
}

// u8g2gl_range_step
// Works on the distance from the lowest value, unsigned, because the distance
// between two 32-bit values does not fit in a signed one.
int32_t u8g2gl_range_step(const u8g2gl_range& range, int32_t value, bool up) {
    const int32_t from = u8g2gl_range_clamp(range, value);
    if (range.step <= 0 || range.max_value <= range.min_value) {
        return from;
    }
    const uint32_t lowest = static_cast<uint32_t>(range.min_value);
    const uint32_t span = static_cast<uint32_t>(range.max_value) - lowest;
    const uint32_t step = static_cast<uint32_t>(range.step);
    const uint32_t offset = static_cast<uint32_t>(from) - lowest;
    const uint32_t past = offset % step;
    uint32_t next = offset - past;
    if (up) {
        next = span - next <= step ? span : next + step;
    } else if (past == 0) {
        next = next < step ? 0 : next - step;
    }
    return static_cast<int32_t>(lowest + next);
}
