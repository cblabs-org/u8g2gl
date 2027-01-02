/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinner/u8g2gl_spinner.cpp
 *
 * Purpose: Implements what the two kinds of spinner share: which step is due,
 *          and that none is taken while the spinner cannot be seen.
 *
 * Description: The setters, the steps and the drawing
 *
 * Implements:
 * - kSmallest:      The smallest square a spinner is drawn in
 * - u8g2gl_spinner: set_type(), set_turn_duration_ms()
 * - u8g2gl_spinner: tick(), render() [u8g2gl_obj]
 */
#include "widgets/spinner/u8g2gl_spinner.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// Below this the dots run into each other, and a turn looks like noise.
constexpr int16_t kSmallest = 8;

}  // namespace

// u8g2gl_spinner
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_spinner::u8g2gl_spinner() = default;

// u8g2gl_spinner::set_type
//   type — the kind, a constant
void u8g2gl_spinner::set_type(const u8g2gl_spinner_type& type) {
    type_ = &type;
    mark_dirty();
}

// u8g2gl_spinner::set_turn_duration_ms
//   ms — how long the steps of a turn take together
void u8g2gl_spinner::set_turn_duration_ms(uint16_t ms) {
    turn_duration_ms_ = ms;
    mark_dirty();
}

// u8g2gl_spinner::tick
//   now_ms — current system millisecond timestamp
uint32_t u8g2gl_spinner::tick(uint32_t now_ms) {
    // --- Step 1: One so fast that a step takes no time stands still ---
    const uint16_t each = turn_duration_ms_ / U8G2GL_SPINNER_STEPS;
    if (each == 0) {
        return U8G2GL_IDLE;
    }

    // --- Step 2: The step due now, kept while stopped too, for the next frame that shows it ---
    const uint8_t due = static_cast<uint8_t>(now_ms / each % U8G2GL_SPINNER_STEPS);
    const bool moved = due != step_;
    step_ = due;

    // --- Step 3: The last step was never drawn, so nobody can see this one ---
    if (state_ != state::DRAWN) {
        state_ = state::STOPPED;
        return U8G2GL_IDLE;
    }
    if (moved) {
        state_ = state::WAITING;
        mark_dirty();
    }
    return each - now_ms % each;
}

// u8g2gl_spinner::render
//   display — U8G2 display driver instance
void u8g2gl_spinner::render(U8G2& display) {
    // --- Step 1: It can be seen after all ---
    // The tick before this frame said there was nothing to wait for, so the
    // loop would sleep. One more frame has it ticked again at once.
    if (state_ == state::STOPPED) {
        mark_dirty();
    }
    state_ = state::DRAWN;

    // --- Step 2: The largest square that fits, in the middle ---
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    const int16_t size = static_cast<int16_t>((w_ < h_ ? w_ : h_) - 2 * style.padding);
    if (type_ == nullptr || size < kSmallest) {
        return;
    }
    type_->draw(display, static_cast<int16_t>(x_ + (w_ - size) / 2), static_cast<int16_t>(y_ + (h_ - size) / 2), size,
                step_);
}
