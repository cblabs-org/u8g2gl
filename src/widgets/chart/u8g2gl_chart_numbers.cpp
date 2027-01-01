/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart_numbers.cpp
 *
 * Purpose: Writes the two ends of a chart's scale beside it. Without snprintf(),
 *          as every number the runtime writes itself.
 *
 * Description: A whole number with its decimal point, and the two of them in a
 *              column at the left, both ending at its right edge.
 *
 * Implements:
 * - kNumberSize, kNumberGap: Their sizes (file scope)
 * - write_number(): One number, with its point (file scope)
 * - u8g2gl_chart_numbers()
 */
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_format_private.h"
#include "widgets/chart/u8g2gl_chart.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// The longest number: a minus sign, ten digits, a point and the terminator.
constexpr size_t kNumberSize = 16;

// The empty columns between the numbers and the chart.
constexpr int16_t kNumberGap = 2;

// write_number
//   text     — where it goes, kNumberSize characters
//   value    — the number, before its point is placed
//   decimals — digits after the point
void write_number(char* text, int32_t value, uint8_t decimals) {
    // One digit more than follow the point, so that 5 with one decimal is 0.5.
    size_t length = u8g2gl_format_signed(text, kNumberSize - 1, value, static_cast<uint8_t>(decimals + 1));
    if (decimals == 0) {
        return;
    }
    // The last digits and the terminator move along, to let the point in.
    for (uint8_t moved = 0; moved <= decimals; ++moved, --length) {
        text[length + 1] = text[length];
    }
    text[length + 1] = '.';
}

}  // namespace

void u8g2gl_chart_numbers(U8G2& display, const u8g2gl_style& style, uint8_t decimals, u8g2gl_chart_area& area) {
    // --- Step 1: Both numbers, and the wider one's width ---
    if (style.font == nullptr) {
        return;
    }
    display.setFont(style.font);
    display.setFontMode(static_cast<uint8_t>(style.font_mode));
    char high[kNumberSize];
    char low[kNumberSize];
    write_number(high, area.highest, decimals);
    write_number(low, area.lowest, decimals);
    const int16_t high_width = static_cast<int16_t>(display.getUTF8Width(high));
    const int16_t low_width = static_cast<int16_t>(display.getUTF8Width(low));
    const int16_t width = high_width > low_width ? high_width : low_width;

    // --- Step 2: One at the top, and one at the bottom if they do not touch ---
    // Text is placed by the top of its font's box, which reaches `ascent` above
    // the baseline; the digits reach no higher than an 'A' does. A font of
    // digits alone may not say how high that is.
    const int ascent = static_cast<int>(display.getAscent());
    const int letter = display.getU8g2()->font_info.ascent_A;
    const int capital = letter > 0 ? letter : ascent;
    display.drawUTF8(u8g2gl_coord_pos(area.x + width - high_width), u8g2gl_coord_pos(area.y + capital - ascent), high);
    if (area.height > 2 * capital) {
        display.drawUTF8(u8g2gl_coord_pos(area.x + width - low_width), u8g2gl_coord_pos(area.y + area.height - ascent), low);
    }

    // --- Step 3: The rest is the chart's ---
    area.x = static_cast<int16_t>(area.x + width + kNumberGap);
    area.width = static_cast<int16_t>(area.width - width - kNumberGap);
}
