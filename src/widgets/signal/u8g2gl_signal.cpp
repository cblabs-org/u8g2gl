/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/signal/u8g2gl_signal.cpp
 *
 * Purpose: Implements what the two kinds of signal share: which step a strength
 *          is, and when the step shown follows it.
 *
 * Description: The accessors, the steady binding, the cross and the drawing
 *
 * Implements:
 * - u8g2gl_signal_cross(): The cross for a strength that is not known
 * - u8g2gl_signal: set_type(), set_range(), set_value(), get_level(), level_of()
 * - u8g2gl_signal: bind_value(), on_value_changed()
 * - u8g2gl_signal: tick(), render() [u8g2gl_obj]
 */
#include "widgets/signal/u8g2gl_signal.h"
#include "draw/u8g2gl_draw.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// u8g2gl_signal_cross
//   size — its width and height; in an odd one the two strokes share a pixel
void u8g2gl_signal_cross(U8G2& display, int16_t x, int16_t y, int16_t size) {
    for (int16_t i = 0; i < size; ++i) {
        const int16_t other = static_cast<int16_t>(size - 1 - i);
        const int16_t row = static_cast<int16_t>(y + i);
        u8g2gl_draw_pixel(display, static_cast<int16_t>(x + i), row);
        if (other != i) {
            u8g2gl_draw_pixel(display, static_cast<int16_t>(x + other), row);
        }
    }
}

// u8g2gl_signal
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_signal::u8g2gl_signal() = default;

// u8g2gl_signal::set_type
//   type — the kind, a constant
void u8g2gl_signal::set_type(const u8g2gl_signal_type& type) {
    type_ = &type;
    mark_dirty();
}

// u8g2gl_signal::set_range
// Always marks the frame dirty: the designer changes a range in place.
//   range — the constant to use
void u8g2gl_signal::set_range(const u8g2gl_range& range) {
    range_ = &range;
    mark_dirty();
}

// u8g2gl_signal::level_of
// The two lines between the ends are a third and two thirds of the way, rounded
// up to a whole number. Unsigned, so that no range is too long to measure.
//   value — a strength, with or without a margin
int8_t u8g2gl_signal::level_of(int32_t value) const {
    if (value < range_->min_value) {
        return 0;
    }
    if (value >= range_->max_value) {
        return 4;
    }
    const uint32_t span = static_cast<uint32_t>(range_->max_value) - static_cast<uint32_t>(range_->min_value);
    const uint32_t offset = static_cast<uint32_t>(value) - static_cast<uint32_t>(range_->min_value);
    const uint32_t third = span / 3;
    if (offset >= span - third) {
        return 3;
    }
    return offset >= third + (span % 3 != 0 ? 1 : 0) ? 2 : 1;
}

int8_t u8g2gl_signal::get_level() const {
    if (value_ == U8G2GL_NO_READING || (range_->max_value < 0 && value_ >= 0)) {
        return -1;
    }
    return level_of(value_);
}

// u8g2gl_signal::set_value
//   value — the new strength
void u8g2gl_signal::set_value(int32_t value) {
    const int8_t before = get_level();
    value_ = value;
    if (get_level() != before) {
        mark_dirty();
    }
}

// u8g2gl_signal::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this signal
bool u8g2gl_signal::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_signal::on_value_changed);
}

// u8g2gl_signal::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
// A strength only just past a line is not taken: the one before it stays, which
// is all the memory this needs. To and from not known is never held back.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_signal::on_value_changed(void* binding) {
    auto* signal = static_cast<u8g2gl_signal*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (signal == nullptr || subject == nullptr) {
        return;
    }
    const int32_t before = signal->value_;
    const int8_t shown = signal->get_level();
    const int32_t value = subject->get();
    signal->value_ = value;
    const int8_t level = signal->get_level();
    if (level == shown) {
        return;
    }
    if (level >= 0 && shown >= 0) {
        // A quarter of one of the three steps between the ends, back towards
        // the step shown. Held to what fits, for a range at the end of int32_t.
        const int32_t margin = static_cast<int32_t>((static_cast<uint32_t>(signal->range_->max_value) -
                                                     static_cast<uint32_t>(signal->range_->min_value)) / 12);
        bool clear;
        if (level > shown) {
            clear = signal->level_of(value < INT32_MIN + margin ? INT32_MIN : value - margin) > shown;
        } else {
            clear = signal->level_of(value > INT32_MAX - margin ? INT32_MAX : value + margin) < shown;
        }
        if (!clear) {
            signal->value_ = before;
            return;
        }
    }
    signal->mark_dirty();
}

// u8g2gl_signal::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_signal::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_signal::render
//   display — U8G2 display driver instance
void u8g2gl_signal::render(U8G2& display) {
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    const int16_t width = static_cast<int16_t>(w_ - 2 * style.padding);
    const int16_t height = static_cast<int16_t>(h_ - 2 * style.padding);
    if (type_ == nullptr || width <= 0 || height <= 0) {
        return;
    }
    type_->draw(display, static_cast<int16_t>(x_ + style.padding), static_cast<int16_t>(y_ + style.padding), width,
                height, get_level());
}
