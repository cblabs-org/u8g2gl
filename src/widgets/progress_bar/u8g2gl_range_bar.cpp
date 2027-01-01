/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/progress_bar/u8g2gl_range_bar.cpp
 *
 * Purpose: Implements the progress bar with a range: turning a value into the
 *          percentage u8g2gl_progress_bar keeps and draws.
 *
 * Description: The range, the value and the binding
 *
 * Implements:
 * - u8g2gl_range_bar: set_range(), get_range()
 * - u8g2gl_range_bar: set_value(), bind_value(), on_value_changed()
 */
#include "widgets/progress_bar/u8g2gl_range_bar.h"

// u8g2gl_range_bar
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_range_bar::u8g2gl_range_bar() : range_(&u8g2gl_range_of<0, 100>::value) {}

// u8g2gl_range_bar::set_range
// Changes nothing on the display: the bar keeps a percentage, not the value.
//   range — the constant to use
void u8g2gl_range_bar::set_range(const u8g2gl_range& range) {
    range_ = &range;
}

const u8g2gl_range& u8g2gl_range_bar::get_range() const {
    return *range_;
}

// u8g2gl_range_bar::set_value
// Rounds down, unlike u8g2gl_range_share(): a bar at 100 is finished, so a value
// just short of the highest must not show as it. Both distances are halved only
// while their product with 100 would not fit 32 bits, and the highest value is
// told apart first, because halving can make the two equal.
//   value — the new value, in the range
void u8g2gl_range_bar::set_value(int32_t value) {
    const int32_t held = u8g2gl_range_clamp(*range_, value);
    uint32_t percent = 0;
    if (range_->max_value > range_->min_value) {
        const uint32_t lowest = static_cast<uint32_t>(range_->min_value);
        uint32_t span = static_cast<uint32_t>(range_->max_value) - lowest;
        uint32_t offset = static_cast<uint32_t>(held) - lowest;
        while (span > UINT32_MAX / 100) {
            span >>= 1;
            offset >>= 1;
        }
        percent = offset * 100 / span;
        if (percent == 100 && held != range_->max_value) {
            percent = 99;
        }
    }
    u8g2gl_progress_bar::set_value(static_cast<int32_t>(percent));
}

// u8g2gl_range_bar::bind_value
// Its own callback, because the base class's sets a percentage.
//   subject — int subject to observe; must outlive this bar
bool u8g2gl_range_bar::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_range_bar::on_value_changed);
}

// u8g2gl_range_bar::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_range_bar::on_value_changed(void* binding) {
    auto* bar = static_cast<u8g2gl_range_bar*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (bar == nullptr || subject == nullptr) {
        return;
    }
    bar->set_value(subject->get());
}
