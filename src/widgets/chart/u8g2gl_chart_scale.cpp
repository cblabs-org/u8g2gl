/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart_scale.cpp
 *
 * Purpose: A chart's automatic scale. Following the readings exactly would move
 *          the whole picture at almost every new one, so both ends are rounded
 *          outwards to a step that people count in.
 *
 * Description: The readings' ends, rounded outwards, in 32-bit sums throughout
 *
 * Implements:
 * - kSteps: How many steps the readings may span (file scope)
 * - round_step(): The step a span is rounded to (file scope)
 * - u8g2gl_chart_scale_auto()
 */
#include "widgets/chart/u8g2gl_chart.h"

#include <initializer_list>

namespace {

// The most steps between the readings' ends: few enough that the scale moves
// seldom, and enough that the readings fill most of the chart.
constexpr uint32_t kSteps = 5;

// round_step
// The least of 1, 2, 5, 10, 20, 50 and so on that divides a span into kSteps or
// fewer. 1000000000 is enough for any 32-bit span.
//   span — the distance from the lowest to the highest
uint32_t round_step(uint32_t span) {
    uint32_t ten = 1;
    for (;;) {
        for (const uint32_t digit : {1u, 2u, 5u}) {
            // At 1000000000 the product does not fit, and five of them are
            // more than any span.
            if (ten == 1000000000u || span <= kSteps * digit * ten) {
                return digit * ten;
            }
        }
        ten *= 10;
    }
}

}  // namespace

void u8g2gl_chart_scale_auto(const u8g2gl_series_base& series, int32_t smallest, bool from_zero, int32_t& lowest,
                             int32_t& highest) {
    // --- Step 1: The lowest and the highest reading ---
    int32_t low = INT32_MAX;
    int32_t high = INT32_MIN;
    for (uint16_t i = 0, count = series.get_count(); i < count; ++i) {
        const int32_t reading = series.get(i);
        if (reading != U8G2GL_NO_READING) {
            low = reading < low ? reading : low;
            high = reading > high ? reading : high;
        }
    }
    if (low > high) {
        return;  // every one is missing
    }
    if (from_zero) {
        low = low > 0 ? 0 : low;
        high = high < 0 ? 0 : high;
    }

    // --- Step 2: The step: a round one, or as far apart as they have to be ---
    // With the second, a steady reading sits still: its scale moves only when it
    // passes a multiple of that distance. Unsigned, for the distance between two
    // int32_t can need 32 bits.
    const uint32_t span = static_cast<uint32_t>(high) - static_cast<uint32_t>(low);
    const uint32_t least = smallest < 1 ? 1 : static_cast<uint32_t>(smallest);
    const int32_t step = static_cast<int32_t>(span < least ? least : round_step(span));

    // --- Step 3: Outwards to multiples of it, unless that leaves 32 bits ---
    const int32_t past = low % step;  // has low's sign, as the next has high's
    const int32_t over = high % step;
    const int32_t down = past < 0 ? past + step : past;
    int32_t up = over > 0 ? step - over : -over;
    if (down == 0 && up == 0 && span == 0) {
        up = step;  // one reading, on a multiple
    }
    lowest = low < INT32_MIN + down ? INT32_MIN : low - down;
    highest = high > INT32_MAX - up ? INT32_MAX : high + up;
}
