/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/radio/u8g2gl_radio.cpp
 *
 * Purpose: Implements the radio button. Its caption works as the checkbox's
 *          does; its state is whether the bound subject holds its value.
 *
 * Description: The accessors, the two-way value binding, the press, and the
 *              drawing of the circle, dot and caption
 *
 * Implements:
 * - kMinMark: The smallest circle
 * - column_height(): The rows a disc fills in one column (file scope)
 * - draw_disc(): A circle, hollow or solid (file scope)
 * - draw_mark(): The circle, and the dot in it (file scope)
 * - u8g2gl_radio: set_text(), get_text(), set_value(), get_value(), is_on(), bind_value()
 * - u8g2gl_radio: set_on(), on_value_changed(), the binding's observer callback
 * - u8g2gl_radio: on_press_input(), tick(), render() [u8g2gl_obj]
 */
#include "widgets/radio/u8g2gl_radio.h"
#include "core/u8g2gl_coord.h"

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

// The smallest circle with a hole in it.
constexpr int16_t kMinMark = 5;

// column_height
// How many rows a disc fills in one of its columns, always as odd or even as
// its size, so that it is centred.
//   size   — the disc's width and height
//   column — which column, from 0
int16_t column_height(int16_t size, int16_t column) {
    // In half pixels from the centre, so that even sizes need no fraction.
    const int32_t across = 2 * column - (size - 1);
    int16_t height = size;
    while (height > 0 && across * across + (height - 1) * (height - 1) > size * size) {
        height = static_cast<int16_t>(height - 2);
    }
    return height;
}

// draw_disc
// A circle, or a filled one, from vertical lines, so that it links no more of
// U8G2 than a text does. No pixel is drawn twice, so it is right under an xor
// draw colour too.
//   display — U8G2 display driver instance, the draw colour set
//   x, y    — its top-left corner
//   size    — its width and height
//   solid   — filled, or only its edge
void draw_disc(U8G2& display, int16_t x, int16_t y, int16_t size, bool solid) {
    for (int16_t column = 0; column < size; ++column) {
        const int16_t height = column_height(size, column);
        const int16_t gap = static_cast<int16_t>((size - height) / 2);
        const u8g2_uint_t at = u8g2gl_coord_pos(x + column);
        // The edge reaches down to where the column further out begins.
        const int16_t outer = static_cast<int16_t>(column < size / 2 ? column - 1 : column + 1);
        const int16_t beyond = outer < 0 || outer >= size ? 0 : column_height(size, outer);
        const int16_t edge = static_cast<int16_t>((height - beyond) / 2 > 1 ? (height - beyond) / 2 : 1);
        if (solid || beyond == 0) {
            display.drawVLine(at, u8g2gl_coord_pos(y + gap), static_cast<u8g2_uint_t>(height));
        } else {
            display.drawVLine(at, u8g2gl_coord_pos(y + gap), static_cast<u8g2_uint_t>(edge));
            display.drawVLine(at, u8g2gl_coord_pos(y + gap + height - edge), static_cast<u8g2_uint_t>(edge));
        }
    }
}

// draw_mark
// The circle, and when it is on the dot: a pixel clear of the circle, except
// that the smallest has no room for that and is filled.
//   display — U8G2 display driver instance, the draw colour set
//   x, y    — the circle's top-left corner
//   size    — its width and height, at least kMinMark
//   on      — whether to draw the dot
void draw_mark(U8G2& display, int16_t x, int16_t y, int16_t size, bool on) {
    draw_disc(display, x, y, size, on && size == kMinMark);
    if (on && size > kMinMark) {
        draw_disc(display, static_cast<int16_t>(x + 2), static_cast<int16_t>(y + 2), static_cast<int16_t>(size - 4),
                  true);
    }
}

}  // namespace

// u8g2gl_radio
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_radio::u8g2gl_radio() = default;

// u8g2gl_radio::set_text
// Stores the pointer and marks the frame dirty, always: the caller may have
// changed the text behind the same pointer.
//   text — null-terminated UTF-8, or nullptr for no caption
void u8g2gl_radio::set_text(const char* text) {
    text_ = text;
    mark_dirty();
}

const char* u8g2gl_radio::get_text() const {
    return text_;
}

// u8g2gl_radio::set_value
// A bound one is compared again, so its value may be set before the binding or
// after it.
//   value — the value it stands for
void u8g2gl_radio::set_value(int32_t value) {
    value_ = value;
    auto* subject = static_cast<u8g2gl_subject_int_base*>(bound_value_subject(&u8g2gl_radio::on_value_changed));
    if (subject != nullptr) {
        set_on(subject->get() == value_);
    }
}

int32_t u8g2gl_radio::get_value() const {
    return value_;
}

bool u8g2gl_radio::is_on() const {
    return on_;
}

// u8g2gl_radio::set_on
//   on — whether it is the chosen one
void u8g2gl_radio::set_on(bool on) {
    if (on_ != on) {
        on_ = on;
        mark_dirty();
    }
}

// u8g2gl_radio::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this radio button
bool u8g2gl_radio::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_radio::on_value_changed);
}

// u8g2gl_radio::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_radio::on_value_changed(void* binding) {
    auto* radio = static_cast<u8g2gl_radio*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (radio == nullptr || subject == nullptr) {
        return;
    }
    radio->set_on(subject->get() == radio->value_);
}

// u8g2gl_radio::on_press_input
// A bound one writes its subject, whose observers turn this one on and the
// others off, which leaves set_on() nothing to do.
bool u8g2gl_radio::on_press_input() {
    if (on_) {
        return false;
    }
    auto* subject = static_cast<u8g2gl_subject_int_base*>(bound_value_subject(&u8g2gl_radio::on_value_changed));
    if (subject != nullptr) {
        subject->set(value_);
    }
    set_on(true);
    return true;
}

// u8g2gl_radio::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_radio::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_radio::render
//   display — U8G2 display driver instance
void u8g2gl_radio::render(U8G2& display) {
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

    // --- Step 2: Place the line of text, and the circle level with its capitals ---
    // Placed as a label's is, by the font's whole height. The circle stands on the
    // baseline and is as tall as an 'A', which is not getAscent(): under the
    // framework's height mode (§11.3) that is the tallest accented letter.
    const int ascent = static_cast<int>(display.getAscent());
    const int font_height = ascent - static_cast<int>(display.getDescent());
    const int16_t text_y = static_cast<int16_t>(y_ + (h_ - font_height) / 2);
    const int16_t capital = display.getU8g2()->font_info.ascent_A;
    const int16_t size = capital > kMinMark ? capital : kMinMark;
    // `border` moves nothing, so a focus style that only frames does not make
    // the content jump.
    const int16_t left = static_cast<int16_t>(x_ + style.padding);
    draw_mark(display, left, static_cast<int16_t>(text_y + ascent - size), size, on_);

    // --- Step 3: The caption, cut off by the element's own clip ---
    // A binding wins over the literal and is read now, into a stack buffer.
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* bound = bound_text(buffer, sizeof(buffer));
    const char* text = bound != nullptr ? bound : text_;
    if (text == nullptr || text[0] == '\0') {
        return;
    }
    // A gap of about a third of the circle, which is close to the font's space.
    const int16_t text_x = static_cast<int16_t>(left + size + (size + 4) / 3);
    display.drawUTF8(u8g2gl_coord_pos(text_x), u8g2gl_coord_pos(text_y), text);
}
