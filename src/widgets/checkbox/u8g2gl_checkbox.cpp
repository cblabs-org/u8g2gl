/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/checkbox/u8g2gl_checkbox.cpp
 *
 * Purpose: Implements the checkbox. Its state works as the switch's does; its
 *          caption works as the button's does. What is its own is the tick,
 *          drawn from vertical lines so that it scales with the font and links
 *          no more of U8G2 than a text does.
 *
 * Description: The accessors, the two-way value binding, the press, and the
 *              drawing of the box, tick and caption
 *
 * Implements:
 * - kMinMark: The smallest box that holds a tick
 * - draw_mark(): The box, and the tick in it (file scope)
 * - u8g2gl_checkbox: set_text(), get_text(), set_value(), get_value(), bind_value()
 * - u8g2gl_checkbox: on_value_changed(), the binding's observer callback
 * - u8g2gl_checkbox: on_press_input(), tick(), render() [u8g2gl_obj]
 */
#include "widgets/checkbox/u8g2gl_checkbox.h"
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

// The smallest box that holds a tick: a frame round 3 x 3 pixels.
constexpr int16_t kMinMark = 5;

// draw_mark
// The box, and when ticked the tick: one vertical line in each column inside
// the frame, going down for the first third and up for the rest. From 9 pixels
// it is thicker and a pixel clear of the frame; below that there is room for
// neither, except that the smallest box needs the weight to look ticked at all.
// No pixel is drawn twice, so it is right under an xor draw colour too.
//   display — U8G2 display driver instance, the draw colour set
//   x, y    — the box's top-left corner
//   size    — its width and height, at least kMinMark
//   ticked  — whether to draw the tick
void draw_mark(U8G2& display, int16_t x, int16_t y, int16_t size, bool ticked) {
    const u8g2_uint_t side = static_cast<u8g2_uint_t>(size);
    display.drawFrame(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), side, side);
    if (!ticked) {
        return;
    }
    const int16_t inset = size >= 9 ? 2 : 1;
    const int16_t span = static_cast<int16_t>(size - 2 * inset);
    const int16_t thick = static_cast<int16_t>(size > kMinMark && size < 9 ? 1 : 2 + span / 10);
    const int16_t corner = static_cast<int16_t>(span == 3 ? 1 : (span - 1) / 3);
    // The long arm climbs span - 1 - corner rows, so the tick is that much
    // plus its thickness tall, and is centred in the space it has.
    const int16_t tall = static_cast<int16_t>(span - 1 - corner + thick);
    const int16_t lowest = static_cast<int16_t>(y + inset + (span - tall + 1) / 2 + tall - thick);
    for (int16_t column = 0; column < span; ++column) {
        const int16_t rise = static_cast<int16_t>(column < corner ? corner - column : column - corner);
        display.drawVLine(u8g2gl_coord_pos(x + inset + column), u8g2gl_coord_pos(lowest - rise),
                          static_cast<u8g2_uint_t>(thick));
    }
}

}  // namespace

// u8g2gl_checkbox
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_checkbox::u8g2gl_checkbox() = default;

// u8g2gl_checkbox::set_text
// Stores the pointer and marks the frame dirty, always: the caller may have
// changed the text behind the same pointer.
//   text — null-terminated UTF-8, or nullptr for no caption
void u8g2gl_checkbox::set_text(const char* text) {
    text_ = text;
    mark_dirty();
}

const char* u8g2gl_checkbox::get_text() const {
    return text_;
}

// u8g2gl_checkbox::set_value
//   on — true for ticked, false for empty
void u8g2gl_checkbox::set_value(bool on) {
    if (value_ != on) {
        value_ = on;
        mark_dirty();
    }
}

bool u8g2gl_checkbox::get_value() const {
    return value_;
}

// u8g2gl_checkbox::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — bool subject to observe; must outlive this checkbox
bool u8g2gl_checkbox::bind_value(u8g2gl_subject_bool_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_BOOL, &u8g2gl_checkbox::on_value_changed);
}

// u8g2gl_checkbox::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_checkbox::on_value_changed(void* binding) {
    auto* box = static_cast<u8g2gl_checkbox*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_bool_base*>(binding_subject(binding));
    if (box == nullptr || subject == nullptr) {
        return;
    }
    box->set_value(subject->get());
}

// u8g2gl_checkbox::on_press_input
// A bound checkbox writes its subject, whose observer applies the value here
// and everywhere else it is bound, which leaves set_value() nothing to do; an
// unbound one sets itself.
bool u8g2gl_checkbox::on_press_input() {
    const bool next = !value_;
    auto* subject = static_cast<u8g2gl_subject_bool_base*>(
        bound_value_subject(&u8g2gl_checkbox::on_value_changed));
    if (subject != nullptr) {
        subject->set(next);
    }
    set_value(next);
    return true;
}

// u8g2gl_checkbox::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_checkbox::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_checkbox::render
//   display — U8G2 display driver instance
void u8g2gl_checkbox::render(U8G2& display) {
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

    // --- Step 2: Place the line of text, and the box level with its capitals ---
    // Placed as a label's is, by the font's whole height. The box stands on the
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
    draw_mark(display, left, static_cast<int16_t>(text_y + ascent - size), size, value_);

    // --- Step 3: The caption, cut off by the element's own clip ---
    // A binding wins over the literal and is read now, into a stack buffer.
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* bound = bound_text(buffer, sizeof(buffer));
    const char* text = bound != nullptr ? bound : text_;
    if (text == nullptr || text[0] == '\0') {
        return;
    }
    // A gap of about a third of the box, which is close to the font's space.
    const int16_t text_x = static_cast<int16_t>(left + size + (size + 4) / 3);
    display.drawUTF8(u8g2gl_coord_pos(text_x), u8g2gl_coord_pos(text_y), text);
}
