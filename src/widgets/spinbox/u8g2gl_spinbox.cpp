/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinbox/u8g2gl_spinbox.cpp
 *
 * Purpose: Implements the number stepper's text and drawing. Its value and
 *          steps are u8g2gl_range_control's.
 *
 * Description: The number written with a point, a width and text round it, and
 *              the two arrows
 *
 * Implements:
 * - kMaxDecimals, kNumberSize: The most digits after the point, and the longest number (file scope)
 * - text_buffer: Characters written one at a time, cut to fit (file scope)
 * - write_number(): The number, with its point, sign and width (file scope)
 * - write_text(): The number inside its format (file scope)
 * - draw_arrow(): One arrow, hollow or solid (file scope)
 * - u8g2gl_spinbox: set_format(), get_format(), set_decimals(), get_decimals()
 * - u8g2gl_spinbox: render() [u8g2gl_obj]
 */
#include "widgets/spinbox/u8g2gl_spinbox.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_format_private.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// The most digits after the point: a 32-bit number has ten.
constexpr uint8_t kMaxDecimals = 9;

// The longest number: a minus sign, ten digits, a point and the terminator.
constexpr size_t kNumberSize = 16;

// text_buffer
// Characters written one at a time into a caller's array, cut to fit and
// always terminated.
struct text_buffer {
    char* text;       // the array
    size_t capacity;  // its size, the terminator included, at least 1
    size_t length;    // characters written

    // Adds one character, if there is room.
    void put(char c) {
        if (length + 1 < capacity) {
            text[length++] = c;
        }
    }
};

// write_number
// The sign, then zeros or spaces up to the width, then the digits with the
// point among them.
//   out      — where it goes
//   value    — the number, before the point is placed
//   decimals — digits after the point
//   plus     — whether a number of 0 or more gets a plus sign
//   zeros    — whether the width is filled with zeros, after the sign
//   width    — the fewest characters
void write_number(text_buffer& out, int32_t value, uint8_t decimals, bool plus, bool zeros, uint8_t width) {
    // One digit more than follow the point, so that 5 with one decimal is 0.5.
    char digits[kNumberSize];
    size_t count = u8g2gl_format_signed(digits, sizeof(digits), value, static_cast<uint8_t>(decimals + 1));
    const char* digit = digits;
    char sign = plus ? '+' : '\0';
    if (digits[0] == '-') {
        sign = '-';
        ++digit;
        --count;
    }
    size_t written = count + (sign != '\0' ? 1 : 0) + (decimals > 0 ? 1 : 0);
    if (sign != '\0' && zeros) {
        out.put(sign);
    }
    for (; written < width; ++written) {
        out.put(zeros ? '0' : ' ');
    }
    if (sign != '\0' && !zeros) {
        out.put(sign);
    }
    for (; count > 0; --count) {
        if (count == decimals) {
            out.put('.');
        }
        out.put(*digit++);
    }
}

// write_text
// The format with the number in place of its conversion. The generator refuses
// a format with any other conversion, so one here ends at its first letter.
//   out      — where it goes
//   format   — the format, or nullptr for the number alone
//   value    — the number
//   decimals — digits after the point
void write_text(text_buffer& out, const char* format, int32_t value, uint8_t decimals) {
    for (const char* c = format != nullptr ? format : "%d"; *c != '\0'; ++c) {
        if (*c != '%') {
            out.put(*c);
            continue;
        }
        if (*++c == '%') {
            out.put('%');
            continue;
        }
        bool plus = false;
        bool zeros = false;
        for (; *c == '+' || *c == '0'; ++c) {
            plus = plus || *c == '+';
            zeros = zeros || *c == '0';
        }
        uint8_t width = 0;
        for (; *c >= '0' && *c <= '9'; ++c) {
            width = static_cast<uint8_t>(width * 10 + (*c - '0'));
        }
        write_number(out, value, decimals, plus, zeros, width);
        if (*c == '\0') {
            return;
        }
    }
}

// draw_arrow
// A triangle pointing left or right, one vertical line in each column, so it
// links no more of U8G2 than a text does. Each column is one pixel taller at
// both ends than the one before it.
//   display — U8G2 display driver instance, the draw colour set
//   tip     — the column of the point
//   middle  — the row the point is on
//   columns — how many columns it has
//   right   — whether it points right
//   solid   — filled, or only its edge
void draw_arrow(U8G2& display, int16_t tip, int16_t middle, int16_t columns, bool right, bool solid) {
    for (int16_t i = 0; i < columns; ++i) {
        const u8g2_uint_t x = u8g2gl_coord_pos(right ? tip - i : tip + i);
        if (solid || i == 0 || i == columns - 1) {
            display.drawVLine(x, u8g2gl_coord_pos(middle - i), static_cast<u8g2_uint_t>(2 * i + 1));
        } else {
            display.drawVLine(x, u8g2gl_coord_pos(middle - i), 1);
            display.drawVLine(x, u8g2gl_coord_pos(middle + i), 1);
        }
    }
}

}  // namespace

// u8g2gl_spinbox
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_spinbox::u8g2gl_spinbox() = default;

// u8g2gl_spinbox::set_format
// Always marks the frame dirty: the caller may have changed the text behind
// the same pointer.
//   format — the text with one %d, or nullptr
void u8g2gl_spinbox::set_format(const char* format) {
    format_ = format;
    mark_dirty();
}

const char* u8g2gl_spinbox::get_format() const {
    return format_;
}

// u8g2gl_spinbox::set_decimals
//   decimals — digits after the point; more than 9 is 9
void u8g2gl_spinbox::set_decimals(uint8_t decimals) {
    decimals = decimals > kMaxDecimals ? kMaxDecimals : decimals;
    if (decimals_ != decimals) {
        decimals_ = decimals;
        mark_dirty();
    }
}

uint8_t u8g2gl_spinbox::get_decimals() const {
    return decimals_;
}

// u8g2gl_spinbox::render
//   display — U8G2 display driver instance
void u8g2gl_spinbox::render(U8G2& display) {
    if (w_ <= 0 || h_ <= 0) {
        return;
    }

    // --- Step 1: Apply the resolved style and the inverted look (§12.2) ---
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // --- Step 2: The number, in the middle ---
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    text_buffer out{buffer, sizeof(buffer), 0};
    const int32_t value = get_value();
    write_text(out, format_, value, decimals_);
    buffer[out.length] = '\0';
    const int ascent = static_cast<int>(display.getAscent());
    const int font_height = ascent - static_cast<int>(display.getDescent());
    const int16_t text_y = static_cast<int16_t>(y_ + (h_ - font_height) / 2);
    const int16_t text_w = static_cast<int16_t>(display.getUTF8Width(buffer));
    display.drawUTF8(u8g2gl_coord_pos(x_ + (w_ - text_w) / 2), u8g2gl_coord_pos(text_y), buffer);

    // --- Step 3: The arrows, level with the digits, while it has focus ---
    if (!is_focused() || is_disabled()) {
        return;
    }
    // As tall as a capital letter, but odd, so that the point is on one row,
    // and at least 5 pixels, the smallest with a hole in it.
    const int16_t capital = display.getU8g2()->font_info.ascent_A;
    const int16_t columns = static_cast<int16_t>(capital > 5 ? (capital + 1) / 2 : 3);
    const int16_t middle = static_cast<int16_t>(text_y + ascent - 1 - (capital - 1) / 2);
    const bool solid = is_adjusting();
    const u8g2gl_range& range = get_range();
    if (value > range.min_value) {
        draw_arrow(display, static_cast<int16_t>(x_ + style.padding), middle, columns, false, solid);
    }
    if (value < range.max_value) {
        draw_arrow(display, static_cast<int16_t>(x_ + w_ - 1 - style.padding), middle, columns, true, solid);
    }
}
