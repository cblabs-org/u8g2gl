/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/range_control/u8g2gl_range_control.cpp
 *
 * Purpose: Implements the value, binding and steps a slider and a number
 *          stepper share, once for both.
 *
 * Description: The accessors, the two-way value binding and the steps
 *
 * Implements:
 * - u8g2gl_range_control: set_range(), get_range(), set_value(), get_value(), bind_value()
 * - u8g2gl_range_control: on_value_changed(), the binding's observer callback
 * - u8g2gl_range_control: on_adjust_input(), tick() [u8g2gl_obj]
 */
#include "widgets/range_control/u8g2gl_range_control.h"

// u8g2gl_range_control
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_range_control::u8g2gl_range_control() = default;

// u8g2gl_range_control::set_range
// Always marks the frame dirty: the designer changes a range in place.
//   range — the constant to use
void u8g2gl_range_control::set_range(const u8g2gl_range& range) {
    range_ = &range;
    mark_dirty();
}

const u8g2gl_range& u8g2gl_range_control::get_range() const {
    return *range_;
}

// u8g2gl_range_control::set_value
// Keeps the value as given, so the range may be set before it or after.
//   value — the new value
void u8g2gl_range_control::set_value(int32_t value) {
    if (value_ != value) {
        value_ = value;
        mark_dirty();
    }
}

int32_t u8g2gl_range_control::get_value() const {
    return u8g2gl_range_clamp(*range_, value_);
}

// u8g2gl_range_control::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this control
bool u8g2gl_range_control::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_range_control::on_value_changed);
}

// u8g2gl_range_control::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_range_control::on_value_changed(void* binding) {
    auto* control = static_cast<u8g2gl_range_control*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (control == nullptr || subject == nullptr) {
        return;
    }
    control->set_value(subject->get());
}

// u8g2gl_range_control::on_adjust_input
// A bound control writes its subject, whose observer applies the value here
// and everywhere else it is bound, which leaves set_value() nothing to do; an
// unbound one sets itself. A value outside the range has changed when its
// first step lands on the end it was already shown at: the subject has.
//   what — start, one step, or the end of adjusting
bool u8g2gl_range_control::on_adjust_input(u8g2gl_adjust_t what) {
    if (what != U8G2GL_ADJUST_UP && what != U8G2GL_ADJUST_DOWN) {
        return what == U8G2GL_ADJUST_START;
    }
    const int32_t next = u8g2gl_range_step(*range_, value_, what == U8G2GL_ADJUST_UP);
    if (next == value_) {
        return false;
    }
    auto* subject = static_cast<u8g2gl_subject_int_base*>(
        bound_value_subject(&u8g2gl_range_control::on_value_changed));
    if (subject != nullptr) {
        subject->set(next);
    }
    set_value(next);
    return true;
}

// u8g2gl_range_control::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_range_control::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}
