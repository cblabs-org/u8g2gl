/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/choice/u8g2gl_choice.cpp
 *
 * Purpose: Implements the options, value, binding and highlight a selector and
 *          a list share, once for both.
 *
 * Description: The accessors, the two-way value binding, and the highlight that
 *              becomes the value only at a press
 *
 * Implements:
 * - u8g2gl_choice: set_options(), get_options(), get_option_count()
 * - u8g2gl_choice: set_value(), get_value(), bind_value(), set_cycle(), get_cycle()
 * - u8g2gl_choice: count(), option_text(), shown(), keep_highlight_inside()
 * - u8g2gl_choice: on_value_changed(), the binding's observer callback
 * - u8g2gl_choice: on_adjust_input(), tick() [u8g2gl_obj]
 */
#include "widgets/choice/u8g2gl_choice.h"

// u8g2gl_choice
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_choice::u8g2gl_choice() = default;

// u8g2gl_choice::set_options
// Always marks the frame dirty: the caller may have changed the text behind
// the same pointer.
//   options — options with a bar between them, or nullptr
void u8g2gl_choice::set_options(const char* options) {
    options_ = options;
    mark_dirty();
}

const char* u8g2gl_choice::get_options() const {
    return options_;
}

uint16_t u8g2gl_choice::get_option_count() const {
    return count();
}

// u8g2gl_choice::set_value
// Keeps the value as given, so the options may be set before it or after. The
// highlight follows, so a value that changes while the user is choosing shows.
//   value — the position of the option to choose
void u8g2gl_choice::set_value(int32_t value) {
    if (value_ != value) {
        value_ = value;
        highlight_ = value;
        mark_dirty();
    }
}

int32_t u8g2gl_choice::get_value() const {
    return value_;
}

// u8g2gl_choice::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this control
bool u8g2gl_choice::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_choice::on_value_changed);
}

// u8g2gl_choice::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_choice::on_value_changed(void* binding) {
    auto* control = static_cast<u8g2gl_choice*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (control == nullptr || subject == nullptr) {
        return;
    }
    control->set_value(subject->get());
}

void u8g2gl_choice::set_cycle(bool on) {
    if (cycle_ != on) {
        cycle_ = on;
        mark_dirty();
    }
}

bool u8g2gl_choice::get_cycle() const {
    return cycle_;
}

uint16_t u8g2gl_choice::count() const {
    return u8g2gl_options_count(options_);
}

// u8g2gl_choice::option_text
//   index  — which option
//   buffer — U8G2GL_OPTION_TEXT_SIZE bytes
const char* u8g2gl_choice::option_text(uint16_t index, char* buffer) const {
    u8g2gl_options_get(options_, index, buffer, U8G2GL_OPTION_TEXT_SIZE);
    return buffer;
}

uint16_t u8g2gl_choice::shown() const {
    const int32_t last = static_cast<int32_t>(count()) - 1;
    const int32_t at = highlight_ > last ? last : highlight_;
    return static_cast<uint16_t>(at < 0 ? 0 : at);
}

void u8g2gl_choice::keep_highlight_inside() {
    // Only a moved highlight: one that rests on the value stays with it, so a
    // list filled again after it was cleared shows the chosen row again.
    if (highlight_ != value_) {
        highlight_ = shown();
    }
}

// u8g2gl_choice::on_adjust_input
// A bound control writes its subject, whose observer applies the value here
// and everywhere else it is bound, which leaves set_value() nothing to do; an
// unbound one sets itself. A value outside the options has changed when the
// option it was already shown at is chosen: the subject has.
//   what — start, one step, or the end of adjusting
bool u8g2gl_choice::on_adjust_input(u8g2gl_adjust_t what) {
    const int32_t options = count();
    const int32_t at = shown();
    int32_t next = at;
    switch (what) {
        case U8G2GL_ADJUST_START:
            return true;
        case U8G2GL_ADJUST_UP:
            next = at + 1 < options ? at + 1 : (cycle_ ? 0 : at);
            break;
        case U8G2GL_ADJUST_DOWN:
            next = at > 0 ? at - 1 : (cycle_ && options > 0 ? options - 1 : at);
            break;
        case U8G2GL_ADJUST_FINISH: {
            if (options == 0 || at == value_) {
                highlight_ = value_;
                return false;
            }
            auto* subject = static_cast<u8g2gl_subject_int_base*>(
                bound_value_subject(&u8g2gl_choice::on_value_changed));
            if (subject != nullptr) {
                subject->set(at);
            }
            set_value(at);
            return true;
        }
        case U8G2GL_ADJUST_STOP:
            next = value_;
            break;
        default:
            return false;
    }
    if (highlight_ != next) {
        highlight_ = next;
        mark_dirty();
    }
    return false;
}

// u8g2gl_choice::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_choice::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}
