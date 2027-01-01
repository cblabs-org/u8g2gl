/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_scroll_label.cpp
 *
 * Purpose: Implements the marquee: when each step is due, where the text is,
 *          and how it is drawn while it moves. Its own unit, named by nothing
 *          in u8g2gl_label.cpp, so it is linked only where a
 *          u8g2gl_scroll_label is constructed. The text, its measurement and
 *          clip and dots are u8g2gl_label's, shared rather than copied.
 *
 * Description: Scroll configuration, tick (which raises SCROLL_CYCLE), the
 *              overrides that rewind the marquee when the text, mode or size
 *              changes, its drawing, and the blocked-loop redraw.
 *
 * Implements:
 * - u8g2gl_scroll_label: a label whose text can scroll
 *
 *     Long mode:
 *     - set_long_mode(), get_long_mode()
 *     - is_scrolling_mode():   Whether the current mode is a marquee
 *
 *     Scroll configuration and state:
 *     - set_scroll_px_per_sec(), get_scroll_px_per_sec()
 *     - set_initial_delay_ms(), get_initial_delay_ms()
 *     - set_static_dwell_ms(), get_static_dwell_ms()
 *     - is_scroll_finished(), reset_scroll()
 *     - advance():             The marquee's next step, in tick()
 *     - schedule():            Record the next due time; return the delay
 *
 *     Lifecycle:
 *     - on_size_changed(), tick(), render_animation_update() [u8g2gl_obj]
 *     - invalidate_text(), measure(), draw_text() [u8g2gl_label]
 *     - still_align():         How a text that is not moving is aligned
 *     - render_scroll():       The moving text, or a fitting one, still
 */
#include "widgets/label/u8g2gl_scroll_label.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_helpers.h"
#include "core/u8g2gl_state_saver.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// What design_spec §18 states, held on the targets it is about: every supported
// one has 4-byte pointers.
#ifndef U8G2GL_EDITOR
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_scroll_label) == 52,
              "a u8g2gl_scroll_label is no longer 52 bytes on a 32-bit target (design_spec §18)");
#endif

// u8g2gl_scroll_label
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_scroll_label::u8g2gl_scroll_label() = default;

// u8g2gl_scroll_label::set_long_mode
// Both kinds of mode, through the one guarded change the base makes.
//   mode — any of the U8G2GL_LONG_* values
void u8g2gl_scroll_label::set_long_mode(u8g2gl_long_mode_t mode) {
    change_long_mode(mode);
}

void u8g2gl_scroll_label::set_long_mode(u8g2gl_scroll_mode_t mode) {
    change_long_mode(mode);
}

uint8_t u8g2gl_scroll_label::get_long_mode() const {
    return long_mode_;
}

// u8g2gl_scroll_label::is_scrolling_mode
// The mode, not the text: a text that fits is still under a scrolling mode.
bool u8g2gl_scroll_label::is_scrolling_mode() const {
    return long_mode_ == U8G2GL_LONG_SCROLL || long_mode_ == U8G2GL_LONG_SCROLL_CIRCULAR;
}

// u8g2gl_scroll_label::set_scroll_px_per_sec
// Configures horizontal marquee scroll velocity in pixels per second.
//   px — speed in pixels/sec (default 25)
void u8g2gl_scroll_label::set_scroll_px_per_sec(uint8_t px) {
    scroll_px_per_sec_ = px;
}

uint8_t u8g2gl_scroll_label::get_scroll_px_per_sec() const {
    return scroll_px_per_sec_;
}

// u8g2gl_scroll_label::set_initial_delay_ms
// Configures pause duration before marquee motion starts.
//   ms — initial delay in milliseconds (default 3000)
void u8g2gl_scroll_label::set_initial_delay_ms(uint16_t ms) {
    initial_delay_ms_ = ms;
}

uint16_t u8g2gl_scroll_label::get_initial_delay_ms() const {
    return initial_delay_ms_;
}

// u8g2gl_scroll_label::set_static_dwell_ms
// Configures dwell timeout for text that fits before signaling completion.
//   ms — dwell duration in milliseconds past initial delay (default 5000)
void u8g2gl_scroll_label::set_static_dwell_ms(uint16_t ms) {
    static_dwell_ms_ = ms;
}

uint16_t u8g2gl_scroll_label::get_static_dwell_ms() const {
    return static_dwell_ms_;
}

// u8g2gl_scroll_label::is_scroll_finished
// Query whether static-fit text has finished dwelling. Neither marquee mode
// (U8G2GL_LONG_SCROLL reversing, U8G2GL_LONG_SCROLL_CIRCULAR wrapping) ever
// latches this for the marquee itself — both run indefinitely — see
// set_long_mode().
bool u8g2gl_scroll_label::is_scroll_finished() const {
    return scroll_finished_;
}

// u8g2gl_scroll_label::reset_scroll
// Rewinds marquee offset to the starting coordinate and resets animation
// timers. A rewound label always departs forward, whichever direction it was
// travelling in when reset.
void u8g2gl_scroll_label::reset_scroll() {
    scroll_x_ = 0;
    timing_started_ = false;
    step_rem_ = 0;
    scroll_finished_ = false;
    scroll_forward_ = true;
    mark_dirty();
}

// u8g2gl_scroll_label::invalidate_text
// A finished dwell starts over with the new text; the marquee itself rewinds
// when the text is measured.
void u8g2gl_scroll_label::invalidate_text() {
    scroll_finished_ = false;
    u8g2gl_scroll_label_base::invalidate_text();
}

// u8g2gl_scroll_label::on_size_changed
// A new size may start or stop the scrolling. The rewind also clears
// timing_started_, so the next tick re-seeds the due time.
void u8g2gl_scroll_label::on_size_changed() {
    u8g2gl_scroll_label_base::on_size_changed();
    reset_scroll();
}

// u8g2gl_scroll_label::measure
// Adds what the width decides for a marquee: whether it moves at all, and a
// rewind. clip is not rewound: it has no marquee, and a rewind would mark the
// frame dirty and cost a second frame for nothing.
//   display — U8G2 display driver instance, the label's font set
//   text    — the text; nullptr or "" measures as 0 px wide
bool u8g2gl_scroll_label::measure(U8G2& display, const char* text) {
    const bool overflow_changed = u8g2gl_scroll_label_base::measure(display, text);
    needs_scroll_ = overflow_ && is_scrolling_mode();
    if (long_mode_ != U8G2GL_LONG_CLIP) {
        reset_scroll();
    }
    return overflow_changed;
}

// u8g2gl_scroll_label::draw_text
// A marquee's own path, or the base's for clip and dots.
//   display — U8G2 display driver instance
//   text    — the text to draw, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per the style's valign
//   style   — the resolved style render() draws with
void u8g2gl_scroll_label::draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
    if (is_scrolling_mode()) {
        render_scroll(display, text, draw_y, style);
    } else {
        u8g2gl_scroll_label_base::draw_text(display, text, draw_y, style);
    }
}

// u8g2gl_scroll_label::schedule
// Records when the next scroll step (or dwell end) is due and converts it into
// the delay tick() reports. The one place a deadline leaves this widget, so the
// "never 0" rule is enforced here and not re-argued at every return.
// A due time that is already reached is moved to now + 1: the caller promised
// no wake it cannot keep, and 1 ms is the smallest honest answer.
//   now_ms — the time passed to tick()
//   due_ms — when the next event should happen, on the millisecond clock
uint32_t u8g2gl_scroll_label::schedule(uint32_t now_ms, uint32_t due_ms) {
    // Difference arithmetic: uint32_t milliseconds wrap every 49.7 days, and a
    // plain `<=` on absolute values would misjudge a due time past the wrap.
    const int32_t remaining = static_cast<int32_t>(due_ms - now_ms);
    if (remaining <= 0) {
        next_due_ms_ = now_ms + 1;
        return 1;
    }
    next_due_ms_ = due_ms;
    return static_cast<uint32_t>(remaining);
}

// u8g2gl_scroll_label::tick
// Outside the two scrolling modes the text is still and never animates. Under
// U8G2GL_LONG_SCROLL / U8G2GL_LONG_SCROLL_CIRCULAR, the state machine below
// schedules by DUE TIME rather than by when a step happened to run:
//
//  - a step is due when now >= next_due_ms_, not strictly after it;
//  - the following step is due one interval after the previous DUE time, so a
//    late wake does not push every later step back with it;
//  - the interval is exact (1000 / speed with its remainder carried), so
//    30 px/s averages 30 and not the 30.3 that a truncated 33 ms gives;
//  - a wake more than one interval late takes ONE step and restarts the
//    schedule from now: a stalled loop never bursts to catch up;
//  - the value returned is always >= 1, never 0, so a caller that sleeps for
//    it neither spins nor wakes to find nothing due.
//
// Step 7 of advance() branches on long_mode_ because U8G2GL_LONG_SCROLL has its own
// reversing mechanic while U8G2GL_LONG_SCROLL_CIRCULAR keeps the wrap.
//   now_ms — current system millisecond timestamp
uint32_t u8g2gl_scroll_label::tick(uint32_t now_ms) {
    return advance(now_ms, w_, message_width_);
}

// u8g2gl_scroll_label::advance
//   now_ms  — current system millisecond timestamp
//   extent  — how much of the text the box shows, in screen pixels
//   message — how long the text is, in screen pixels
uint32_t u8g2gl_scroll_label::advance(uint32_t now_ms, int16_t extent, int16_t message) {
    if (!is_scrolling_mode()) {
        return U8G2GL_IDLE;
    }

    // --- Step 1: Guard null or empty text ---
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* text = current_text(buffer);
    if (text == nullptr || text[0] == '\0') {
        return U8G2GL_IDLE;
    }

    // --- Step 2: Request immediate frame if text measurement is pending ---
    // Text measurement requires the U8G2 context and active font, which are
    // only available inside render(). Returning 1 requests an immediate draw.
    if (needs_layout_) {
        return 1;
    }

    // --- Step 3: Handle initial delay ---
    // On the first tick after reset/initialization, establish the initial pause.
    // An explicit flag marks "not started": a timestamp of 0 is a legitimate
    // time (boot, or a wrapped clock), so it cannot double as the sentinel.
    if (!timing_started_) {
        timing_started_ = true;
        step_rem_ = 0;
        return schedule(now_ms, now_ms + initial_delay_ms_);
    }

    // --- Step 4: Handle text that fits (no scroll needed) ---
    // next_due_ms_ is when the current dwell began: the end of the initial
    // delay for the first, the end of the previous dwell after that. Each
    // completed dwell is one cycle (SCROLL_CYCLE), so a fitting text cycles
    // like a scrolling one and a carousel moves on after it; is_scroll_finished()
    // latches on the first and stays true. A dwell of 0 would cycle every
    // millisecond, so it completes once and the label idles.
    if (!needs_scroll_) {
        if (scroll_finished_ && static_dwell_ms_ == 0) {
            return U8G2GL_IDLE;
        }

        const uint32_t dwell_deadline = next_due_ms_ + static_dwell_ms_;
        const int32_t remaining = static_cast<int32_t>(dwell_deadline - now_ms);
        if (remaining > 0) {
            return static_cast<uint32_t>(remaining);
        }

        scroll_finished_ = true;
        uint32_t delay = U8G2GL_IDLE;
        if (static_dwell_ms_ > 0) {
            // The next dwell runs from this one's end, so the cycles keep their
            // period; a wake more than a whole dwell late restarts from now
            // rather than firing a burst of cycles to catch up.
            // next_due_ms_ holds the dwell's start on this path, as the first
            // dwell's does, so the delay is worked out here and not through
            // schedule(), which would store the dwell's end there. It is at
            // least 1: the start is at most now and less than a dwell ago.
            next_due_ms_ = (static_cast<uint32_t>(-remaining) >= static_dwell_ms_) ? now_ms : dwell_deadline;
            delay = next_due_ms_ + static_dwell_ms_ - now_ms;
        }
        // Offered last, with the schedule settled: a handler that sets new
        // text restarts the label (needs_layout_), which the next tick sees.
        offer_child_event(U8G2GL_TRIGGER_SCROLL_CYCLE);
        return delay;
    }

    // --- Step 5: Not yet due: report the time left, which is at least 1 ---
    const int32_t late = static_cast<int32_t>(now_ms - next_due_ms_);
    if (late < 0) {
        return static_cast<uint32_t>(-late);
    }

    // --- Step 6: Work out the step interval and the schedule origin ---
    // A speed of 0 keeps the historical 40 ms default (25 px/s). The interval is
    // the whole-millisecond part of 1000 / speed; the remainder is carried in
    // step_rem_ so that over k steps the elapsed time is exactly
    // floor(k * 1000 / speed), with no truncation error.
    const uint32_t speed = (scroll_px_per_sec_ > 0) ? scroll_px_per_sec_ : 25u;
    const uint32_t interval_ms = 1000u / speed;

    // On time (less than one interval late): the next step is measured from the
    // DUE time. More than that late (a blocked loop, a long frame): measure from
    // now and drop the carried remainder, so one step is taken and the loop is
    // not asked to catch up.
    const bool on_time = static_cast<uint32_t>(late) < interval_ms;
    const uint32_t base_ms = on_time ? next_due_ms_ : now_ms;
    if (!on_time) {
        step_rem_ = 0;
    }

    // --- Step 7: Advance the marquee one pixel, and pick the next due time ---
    bool cycled = false;  // scroll_circular wrapped round: one cycle, offered in Step 8
    // U8G2GL_LONG_SCROLL reverses (LV_LABEL_LONG_SCROLL bounces);
    // U8G2GL_LONG_SCROLL_CIRCULAR below wraps (LV_LABEL_LONG_SCROLL_CIRCULAR
    // loops). These are LVGL's own semantics (§1.4), not a copy-paste split
    // of one behaviour into two — do not collapse them back together.
    if (long_mode_ == U8G2GL_LONG_SCROLL) {
        // scroll_max is the offset at which the text's far (right) edge
        // has just reached the widget's right bound: draw_x + message
        // = (x_ - scroll_max) + message = x_ + extent when
        // scroll_max = message - extent. needs_scroll_ guarantees
        // message > extent here, so scroll_max is always positive.
        const int16_t scroll_max = static_cast<int16_t>(message - extent);

        if (scroll_forward_) {
            scroll_x_++;
            if (scroll_x_ >= scroll_max) {
                // The dwell runs from now, when the edge is actually shown, not
                // from the due time: an on-time-but-late wake would otherwise
                // shorten the pause the viewer sees by up to one interval.
                // Far edge reached: clamp exactly (a wide interval could
                // otherwise overshoot by more than one pixel), dwell using
                // the same static_dwell_ms_ that governs the static-fit
                // pause, and flip direction so the tick after the dwell
                // steps back toward the origin.
                scroll_x_ = scroll_max;
                scroll_forward_ = false;
                step_rem_ = 0;
                mark_dirty();
                return schedule(now_ms, now_ms + static_dwell_ms_);
            }
        } else {
            scroll_x_--;
            if (scroll_x_ <= 0) {
                // Back at the origin: clamp, dwell, flip to depart forward
                // again. Reversing is endless, so this pair of dwells repeats
                // indefinitely rather than latching is_scroll_finished(); a
                // C++ extension hears each return through SCROLL_CYCLE.
                scroll_x_ = 0;
                scroll_forward_ = true;
                step_rem_ = 0;
                mark_dirty();
                // Back at its start: one cycle of `scroll` (SCROLL_CYCLE),
                // offered once the dwell is scheduled.
                const uint32_t delay = schedule(now_ms, now_ms + static_dwell_ms_);
                offer_child_event(U8G2GL_TRIGGER_SCROLL_CYCLE);
                return delay;
            }
        }
    } else {
        // U8G2GL_LONG_SCROLL_CIRCULAR: when the string has fully exited
        // screen left (plus 30px gap for visual polish), wrap to re-enter
        // smoothly from the right edge. Never latches scroll_finished_ — it
        // loops forever; each wrap is one cycle, offered as SCROLL_CYCLE.
        scroll_x_++;
        if (scroll_x_ > message + 30) {
            scroll_x_ = static_cast<int16_t>(-extent);
            cycled = true;
        }
    }

    // --- Step 8: Schedule the next step from the previous due time ---
    uint32_t next_interval_ms = interval_ms;
    const uint32_t rem = static_cast<uint32_t>(step_rem_) + (1000u % speed);
    if (rem >= speed) {
        step_rem_ = static_cast<uint8_t>(rem - speed);
        next_interval_ms++;
    } else {
        step_rem_ = static_cast<uint8_t>(rem);
    }
    mark_dirty();
    const uint32_t delay = schedule(now_ms, base_ms + next_interval_ms);
    if (cycled) {
        offer_child_event(U8G2GL_TRIGGER_SCROLL_CYCLE);
    }
    return delay;
}

// u8g2gl_scroll_label::still_align
// Unlike a still label's plain "default to LEFT" rule, a short message is
// centred unless LEFT was explicitly requested: a deliberate difference, for
// the look of a message board.
//   style — the resolved style
u8g2gl_align_t u8g2gl_scroll_label::still_align(const u8g2gl_style& style) const {
    const bool unsaid = style.align == U8G2GL_ALIGN_LEFT && !style.has(U8G2GL_STYLE_ALIGN);
    return is_scrolling_mode() && unsaid ? U8G2GL_ALIGN_CENTER : style.align;
}

// u8g2gl_scroll_label::render_scroll
// Marquee render path. When the measured text fits (needs_scroll_ false), it is
// drawn still, centred unless told otherwise.
//   display — U8G2 display driver instance
//   text    — the text to draw, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per the style's valign
//   style   — the resolved style render() draws with
void u8g2gl_scroll_label::render_scroll(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
    if (needs_scroll_) {
        // Marquee scrolling: draw with the scroll offset and set no clip. The
        // framework's clip (§11.3) — this label's bounds intersected with every
        // ancestor's — is already in force, and is exactly the label's box
        // within its ancestors, so there is nothing to narrow. A clip of the
        // label's own bounds would replace it, and a label inside a narrower
        // container would paint outside the container.
        //
        // x_ - scroll_x_ is negative on every step once the marquee starts; it
        // wraps explicitly and U8G2 draws the visible part (u8g2gl_coord_pos()).
        display.drawUTF8(u8g2gl_coord_pos(x_ - scroll_x_), u8g2gl_coord_pos(draw_y),
                         text);
        return;
    }

    // Centred, it is the lit span that is centred (centred_x()).
    const u8g2gl_align_t align = still_align(style);
    int16_t draw_x = x_;
    if (align == U8G2GL_ALIGN_RIGHT) {
        draw_x = static_cast<int16_t>(x_ + (w_ - message_width_));
    } else if (align == U8G2GL_ALIGN_CENTER) {
        draw_x = centred_x(message_width_, u8g2gl_text_left_bearing(display, text));
    }
    display.drawUTF8(u8g2gl_coord_pos(draw_x), u8g2gl_coord_pos(draw_y), text);
}

// u8g2gl_scroll_label::render_animation_update
// Targeted redraw for marquee animation while the main loop is blocked.
// No-op outside the two scrolling modes — clip and dots have nothing to
// animate.
//
// This path and ui_handler()'s tick() both advance the same schedule, and that
// is safe: a step moves next_due_ms_ past `now`, so whichever call comes second
// in the same millisecond finds nothing due and takes no step. One due time can
// never advance the marquee twice.
//   display — U8G2 display driver instance
//   now_ms  — current system timestamp in milliseconds
void u8g2gl_scroll_label::render_animation_update(U8G2& display, uint32_t now_ms) {
    if (!is_scrolling_mode()) {
        return;
    }

    // Called outside ui_handler(), so this path opens its own child-event
    // scope: the tick and the measurement below can both raise events.
    const u8g2gl_event_scope event_scope;

    // --- Step 1: Early exit if text is null or empty ---
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* text = current_text(buffer);
    if (text == nullptr || text[0] == '\0') {
        return;
    }

    // --- Step 2: Measure text if layout is uninitialized ---
    // Measuring needs the label's font; the guard puts the caller's back.
    // The shared measurement, so this path reports overflow as render() does.
    if (needs_layout_) {
        bool overflow_changed = false;
        {
            const u8g2gl_state_saver saver(display);
            const uint8_t* font = get_resolved_style().font;
            if (font != nullptr) {
                display.setFont(font);
            }
            overflow_changed = measure(display, text);
        }
        if (overflow_changed) {
            offer_child_event(U8G2GL_TRIGGER_OVERFLOW_CHANGED);
            if (needs_layout_) {
                return;  // A handler changed the text or size: nothing measured is current
            }
        }
    }

    // --- Step 3: Text that fits only needs to tick its dwell timer ---
    if (!needs_scroll_) {
        tick(now_ms);
        return;
    }

    // --- Step 4: Advance tick and check for coordinate change ---
    int16_t old_scroll_x = scroll_x_;
    tick(now_ms);

    // --- Step 5: Partial refresh on pixel shift ---
    // The repaint clears and redraws inside the label's own bounds under the
    // render wrapper's state guard ([D-5], §11.3).
    if (scroll_x_ != old_scroll_x) {
        u8g2gl_repaint_object(display, *this);

        // Hardware partial update to avoid full frame transfer
        u8g2gl_partial_refresh(display, x_, y_, w_, h_);
    }
}
