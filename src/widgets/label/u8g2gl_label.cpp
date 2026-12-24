/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_label.cpp
 *
 * Purpose: Implements u8g2gl_label rendering and lifecycle, including the
 *          marquee state machine absorbed from the deleted
 *          u8g2gl_scrolling_label (PR-3R WO2, [D-19]). Employs a zero-copy
 *          design where the widget holds a const char* pointer rather than an
 *          internal buffer, eliminating RAM duplication on constrained MCUs.
 *
 *          What it draws is decided in one place, current_text(): a bound
 *          subject's text when bind_text() is active, otherwise the literal
 *          set_text() text. Before PR-04 WO10b every path here read only the
 *          literal, so a bound label drew nothing at all.
 *
 *          dots shortens an overflowing text to whole glyphs and "..." and
 *          aligns the result, still without a copy in the object: the prefix
 *          length is measured once per change (fit_dots()) and each render
 *          composes the prefix and "..." on its own stack (render_dots()).
 *
 * Description: Implementation of set_text, get_text, get_valign, the long_mode accessors,
 *              scroll configuration, current_text and the text-binding hook,
 *              tick (which raises SCROLL_CYCLE), render and its per-mode
 *              helpers (the shared measurement, which raises OVERFLOW_CHANGED,
 *              and the dots fit among them), and render_animation_update for
 *              u8g2gl_label; and u8g2gl_text_drawn_width(), the width it
 *              measures every text by.
 *
 * Implements:
 * File scope:
 * - U8G2GL_LABEL_ELLIPSIS, U8G2GL_LABEL_DOTS_BUFFER_SIZE: What dots appends, and its buffer
 * - U8G2GL_UTF8_END, U8G2GL_UTF8_PENDING: U8G2's UTF-8 decoder sentinels
 *
 * Text measurement:
 * - u8g2gl_text_drawn_width():         A text's width as drawUTF8() draws it
 * - u8g2gl_text_left_bearing():        Its first glyph's left bearing
 *
 * - u8g2gl_label: text with long_mode
 *
 *     Text:
 *     - set_text(), get_text(), refresh_text(), current_text()
 *     - invalidate_text():     Force a re-measure on the next render
 *     - on_text_binding_changed() [u8g2gl_obj]
 *     - get_valign()
 *
 *     Long mode and scrolling:
 *     - set_long_mode(), get_long_mode()
 *     - set_scroll_px_per_sec(), get_scroll_px_per_sec()
 *     - set_initial_delay_ms(), get_initial_delay_ms()
 *     - set_static_dwell_ms(), get_static_dwell_ms()
 *     - is_scroll_finished(), reset_scroll()
 *     - schedule():            Record the next due time; return the delay
 *
 *     Lifecycle:
 *     - on_size_changed(), tick(), render(), render_animation_update() [u8g2gl_obj]
 *
 *     Render paths:
 *     - measure():             Width and overflow, once per change
 *     - render_scroll(), render_static(), render_dots()
 *     - aligned_x(), centred_x(): Where an aligned text starts
 *     - fit_dots():            The longest prefix that fits with "..."
 */
#include "widgets/label/u8g2gl_label.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"
#include "core/u8g2gl_helpers.h"
#include "core/u8g2gl_state_saver.h"

#include <cstring>

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// What dots draws after a shortened text, and the stack buffer a render
// composes the two in: the longest prefix, "...", and its terminator.
static constexpr char U8G2GL_LABEL_ELLIPSIS[] = "...";
static constexpr size_t U8G2GL_LABEL_DOTS_BUFFER_SIZE =
    U8G2GL_LABEL_DOTS_PREFIX_MAX + sizeof(U8G2GL_LABEL_ELLIPSIS);

// What U8G2's UTF-8 decoder returns at the end of a text (a terminator or a
// newline, where drawUTF8() stops) and while a glyph's bytes are incomplete.
static constexpr uint16_t U8G2GL_UTF8_END = 0xFFFF;
static constexpr uint16_t U8G2GL_UTF8_PENDING = 0xFFFE;

// u8g2gl_text_drawn_width
// Decodes as drawUTF8() does, glyph by glyph, adding each glyph's advance;
// then puts the last glyph's ink in place of its advance. See the declaration
// for why this is the label's width.
//   display — U8G2 display driver instance, its font set
//   text    — a terminated UTF-8 text, not nullptr
int u8g2gl_text_drawn_width(U8G2& display, const char* text) {
    u8g2_t* u8g2 = display.getU8g2();
    u8x8_utf8_init(u8g2_GetU8x8(u8g2));

    // --- Step 1: Every glyph's advance, remembering the last glyph's ink ---
    // u8g2_GetGlyphWidth() leaves the glyph's bitmap width and x offset in
    // U8G2's decode state. A glyph the font lacks leaves them alone, so the
    // width is cleared first: a missing glyph has no ink, as it draws none.
    int width = 0;
    int last_advance = 0;
    int last_ink = 0;
    for (const char* at = text;; ++at) {
        const uint16_t encoding = u8x8_utf8_next(u8g2_GetU8x8(u8g2), static_cast<uint8_t>(*at));
        if (encoding == U8G2GL_UTF8_END) {
            break;
        }
        if (encoding == U8G2GL_UTF8_PENDING) {
            continue;
        }
        u8g2->font_decode.glyph_width = 0;
        last_advance = u8g2_GetGlyphWidth(u8g2, encoding);
        last_ink = u8g2->font_decode.glyph_width != 0
            ? u8g2->glyph_x_offset + u8g2->font_decode.glyph_width
            : last_advance;
        width += last_advance;
    }

    // --- Step 2: The last glyph ends at its last lit column, not its advance ---
    return width - last_advance + last_ink;
}

// u8g2gl_text_left_bearing
// Decodes the first glyph as drawUTF8() would and reads the x offset
// u8g2_GetGlyphWidth() leaves in U8G2's state, when the glyph has a bitmap.
//   display — U8G2 display driver instance, its font set
//   text    — a terminated UTF-8 text, not nullptr
int u8g2gl_text_left_bearing(U8G2& display, const char* text) {
    u8g2_t* u8g2 = display.getU8g2();
    u8x8_utf8_init(u8g2_GetU8x8(u8g2));
    for (const char* at = text;; ++at) {
        const uint16_t encoding = u8x8_utf8_next(u8g2_GetU8x8(u8g2), static_cast<uint8_t>(*at));
        if (encoding == U8G2GL_UTF8_END) {
            return 0;
        }
        if (encoding != U8G2GL_UTF8_PENDING) {
            // As in u8g2gl_text_drawn_width(): a glyph the font lacks leaves
            // U8G2's state alone, so the width is cleared first.
            u8g2->font_decode.glyph_width = 0;
            u8g2_GetGlyphWidth(u8g2, encoding);
            return u8g2->font_decode.glyph_width != 0 ? u8g2->glyph_x_offset : 0;
        }
    }
}

// u8g2gl_label::set_text
// Stores pointer to the text string and invalidates measured layout if it
// actually changed. Zero-copy: does not duplicate string data or allocate
// memory. Moved unchanged from u8g2gl_scrolling_label — the guard matters for
// every long_mode, not only the scrolling ones, because dots also depends on
// message_width_ being remeasured under the new text.
//   text — null-terminated UTF-8 string, or nullptr to clear
void u8g2gl_label::set_text(const char* text) {
    if (text_ != text) {
        text_ = text;
        invalidate_text();
    }
}

// u8g2gl_label::get_text
// Accessor for the literal text pointer; see current_text() for what is drawn.
const char* u8g2gl_label::get_text() const {
    return text_;
}

// u8g2gl_label::refresh_text
// The public way to say the buffer behind text_ was rewritten in place. The
// pointer is unchanged, so set_text()'s guard would ignore it; the work is
// exactly a binding notification's, so both share invalidate_text().
void u8g2gl_label::refresh_text() {
    invalidate_text();
}

// u8g2gl_label::invalidate_text
// The drawn text changed: its measured width is stale, so dots and the
// scrolling modes re-measure on the next render (which also rewinds the
// marquee), a finished dwell starts over, and a frame is scheduled.
void u8g2gl_label::invalidate_text() {
    needs_layout_ = true;
    scroll_finished_ = false;
    mark_dirty();
}

// u8g2gl_label::on_text_binding_changed
// A bound subject changed, or was just bound. For a string subject the pointer
// the label draws is the subject's own buffer, unchanged by set(), so no
// pointer comparison could notice the new text — the width has to be
// invalidated here, on the notification itself.
void u8g2gl_label::on_text_binding_changed() {
    invalidate_text();
}

// u8g2gl_label::current_text
// The text this label draws now. An active binding wins over the literal
// whichever was set first — the manifest's "Overridden when bind_text is
// active" — because the binding is consulted first on every read rather than
// copied into text_ when it fires.
//   buffer — U8G2GL_BOUND_TEXT_BUFFER_SIZE bytes on the caller's stack, for a
//            formatted int subject
const char* u8g2gl_label::current_text(char (&buffer)[U8G2GL_BOUND_TEXT_BUFFER_SIZE]) const {
    const char* bound = bound_text(buffer, sizeof(buffer));
    return bound != nullptr ? bound : text_;
}

// u8g2gl_label::get_valign
// Reads the resolved style: set_valign() is u8g2gl_obj's style setter, so the
// label's own value, a style's, or the default all land in style_.valign.
u8g2gl_valign_t u8g2gl_label::get_valign() const {
    return style_.valign;
}

// u8g2gl_label::set_long_mode
// Changes overflow handling, guarded on the value actually changing (WO1's
// change-guard pattern). A real change forces remeasurement on the next
// render — the previous mode's measurement (or lack of one, under clip) may
// no longer be valid for the new mode.
//   mode — one of the U8G2GL_LONG_* values; see the header for what each does
void u8g2gl_label::set_long_mode(u8g2gl_long_mode_t mode) {
    if (mode == long_mode_) {
        return;
    }
    long_mode_ = mode;
    needs_layout_ = true;
    mark_dirty();
}

u8g2gl_long_mode_t u8g2gl_label::get_long_mode() const {
    return long_mode_;
}

// u8g2gl_label::set_scroll_px_per_sec
// Configures horizontal marquee scroll velocity in pixels per second.
//   px — speed in pixels/sec (default 25)
void u8g2gl_label::set_scroll_px_per_sec(uint8_t px) {
    scroll_px_per_sec_ = px;
}

uint8_t u8g2gl_label::get_scroll_px_per_sec() const {
    return scroll_px_per_sec_;
}

// u8g2gl_label::set_initial_delay_ms
// Configures pause duration before marquee motion starts.
//   ms — initial delay in milliseconds (default 3000)
void u8g2gl_label::set_initial_delay_ms(uint16_t ms) {
    initial_delay_ms_ = ms;
}

uint16_t u8g2gl_label::get_initial_delay_ms() const {
    return initial_delay_ms_;
}

// u8g2gl_label::set_static_dwell_ms
// Configures dwell timeout for text that fits before signaling completion.
//   ms — dwell duration in milliseconds past initial delay (default 5000)
void u8g2gl_label::set_static_dwell_ms(uint16_t ms) {
    static_dwell_ms_ = ms;
}

uint16_t u8g2gl_label::get_static_dwell_ms() const {
    return static_dwell_ms_;
}

// u8g2gl_label::is_scroll_finished
// Query whether static-fit text has finished dwelling. Neither marquee mode
// (U8G2GL_LONG_SCROLL reversing, U8G2GL_LONG_SCROLL_CIRCULAR wrapping) ever
// latches this for the marquee itself — both run indefinitely — see
// set_long_mode().
bool u8g2gl_label::is_scroll_finished() const {
    return scroll_finished_;
}

// u8g2gl_label::reset_scroll
// Rewinds marquee offset to the starting coordinate and resets animation
// timers. Moved unchanged from u8g2gl_scrolling_label, plus scroll_forward_
// (WO2b): a rewound label always departs forward, regardless of which
// direction it was travelling in when reset.
void u8g2gl_label::reset_scroll() {
    scroll_x_ = 0;
    timing_started_ = false;
    step_rem_ = 0;
    scroll_finished_ = false;
    scroll_forward_ = true;
    mark_dirty();
}

// u8g2gl_label::on_size_changed
// A new width or height invalidates needs_scroll_ and message_width_. Flag the
// re-measure, and rewind the scroll (which also clears timing_started_ so the
// next tick re-seeds the due time) and mark the frame dirty.
void u8g2gl_label::on_size_changed() {
    needs_layout_ = true;
    reset_scroll();
}

// u8g2gl_label::schedule
// Records when the next scroll step (or dwell end) is due and converts it into
// the delay tick() reports. The one place a deadline leaves this widget, so the
// "never 0" rule is enforced here and not re-argued at every return.
// A due time that is already reached is moved to now + 1: the caller promised
// no wake it cannot keep, and 1 ms is the smallest honest answer.
//   now_ms — the time passed to tick()
//   due_ms — when the next event should happen, on the millisecond clock
uint32_t u8g2gl_label::schedule(uint32_t now_ms, uint32_t due_ms) {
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

// u8g2gl_label::tick
// Outside the two scrolling modes, labels are static text and never animate —
// this is the original u8g2gl_label::tick() contract, preserved for clip and
// dots. Under U8G2GL_LONG_SCROLL / U8G2GL_LONG_SCROLL_CIRCULAR, the state
// machine below schedules by DUE TIME rather than by when a step happened to
// run:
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
// Step 7 branches on long_mode_ because U8G2GL_LONG_SCROLL has its own
// reversing mechanic while U8G2GL_LONG_SCROLL_CIRCULAR keeps the wrap.
//   now_ms — current system millisecond timestamp
uint32_t u8g2gl_label::tick(uint32_t now_ms) {
    if (long_mode_ != U8G2GL_LONG_SCROLL && long_mode_ != U8G2GL_LONG_SCROLL_CIRCULAR) {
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
        // has just reached the widget's right bound: draw_x + message_width_
        // = (x_ - scroll_max) + message_width_ = x_ + w_ when
        // scroll_max = message_width_ - w_. needs_scroll_ guarantees
        // message_width_ > w_ here, so scroll_max is always positive.
        const int16_t scroll_max = static_cast<int16_t>(message_width_ - w_);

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
        if (scroll_x_ > message_width_ + 30) {
            scroll_x_ = static_cast<int16_t>(-w_);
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

// u8g2gl_label::render
// Draws the text onto the display, dispatching to the per-long_mode path.
//   display — U8G2 display driver instance
void u8g2gl_label::render(U8G2& display) {
    // --- Step 1: Resolve the text ---
    // The bound value is read here, at render time, into a stack buffer:
    // U8G2GL_BOUND_TEXT_BUFFER_SIZE bytes for the duration of this call and
    // none per label. U8G2 only draws from the pointer, so nothing outlives it.
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* text = current_text(buffer);

    // The inverted look fills the box first, even with no text to draw in it:
    // `invert` inverts the whole box, and a highlighted empty row still shows.
    const uint8_t content_color = begin_inverted_box(display);

    // An empty text measures 0 px with no call to U8G2, so a text emptied
    // while it overflowed still reports that it no longer does.
    if (text == nullptr || text[0] == '\0') {
        if (needs_layout_ && measure(display, text)) {
            offer_child_event(U8G2GL_TRIGGER_OVERFLOW_CHANGED);
        }
        return;
    }

    // --- Step 2: Apply resolved styles ---
    // U8G2 state is scoped and saved by the framework's u8g2gl_state_saver
    // (§11.3), so font and color changes do not leak into subsequently
    // rendered widgets.
    if (style_.font != nullptr) {
        display.setFont(style_.font);
    }
    display.setDrawColor(content_color);
    display.setFontMode(static_cast<uint8_t>(style_.font_mode));

    // --- Step 3: Measure text once per content/font/mode/size change ---
    // Under the font just set, so measuring adds no U8G2 state change: a frame
    // that measures issues the same calls as one that does not. A bound text
    // keeps the cache honest through on_text_binding_changed(), which
    // invalidates it on every change, so a bound label pays the measurement
    // once per change, not once per frame.
    const bool overflow_changed = needs_layout_ && measure(display, text);

    // --- Step 4: Place the glyph box vertically, per the resolved valign ---
    // The y coordinate is the top of the glyph box: the framework's state
    // guard, u8g2gl_state_saver, establishes setFontPosTop() around every
    // render (§11.3). getAscent() is positive, getDescent() negative, so
    // (ascent - descent) gives total glyph box height. A label with no height
    // has no box to place the text in, so every value draws at its y, as
    // centring always has. The centre's integer division rounds as it always
    // has, so `center` is unchanged to the pixel.
    int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    int y_offset = 0;
    if (h_ > 0) {
        if (style_.valign == U8G2GL_VALIGN_BOTTOM) {
            y_offset = h_ - font_height;
        } else if (style_.valign == U8G2GL_VALIGN_CENTER) {
            y_offset = (h_ - font_height) / 2;
        }
        // U8G2GL_VALIGN_TOP: the glyph box's top is the label's top.
    }
    int16_t draw_y = static_cast<int16_t>(y_ + y_offset);

    // --- Step 5: Dispatch to the mode's render path ---
    if (long_mode_ == U8G2GL_LONG_SCROLL || long_mode_ == U8G2GL_LONG_SCROLL_CIRCULAR) {
        render_scroll(display, text, draw_y);
    } else {
        render_static(display, text, draw_y, long_mode_ == U8G2GL_LONG_DOTS);
    }

    // --- Step 6: Report a change of overflow, once this label is drawn ---
    // Last, so nothing below uses `text` or the measurement after a handler
    // has run: a handler may set new text or a new size, which only marks the
    // label for re-measurement and the frame dirty (ui_handler() cleared the
    // flag before rendering), so the change is drawn on the next frame. The
    // render loop walks a fixed array, so nothing a handler changes can
    // disturb it.
    if (overflow_changed) {
        offer_child_event(U8G2GL_TRIGGER_OVERFLOW_CHANGED);
    }
}

// u8g2gl_label::measure
// The width decides everything that depends on the text: overflow (reported
// in every mode, so even clip measures once per change), whether a scrolling
// mode scrolls, and dots' shortened text. Measured once per change rather than
// per frame ([D-19]'s cost accounting shares message_width_ and needs_layout_
// across the modes). clip is not rewound: it has no marquee, and a rewind
// would mark the frame dirty and cost a second frame for nothing.
//   display — U8G2 display driver instance, the label's font set
//   text    — the text; nullptr or "" measures as 0 px wide
bool u8g2gl_label::measure(U8G2& display, const char* text) {
    const bool had_overflow = overflow_;
    const bool empty = text == nullptr || text[0] == '\0';
    message_width_ = empty ? 0 : static_cast<int16_t>(u8g2gl_text_drawn_width(display, text));
    overflow_ = (w_ > 0) && (message_width_ > w_);
    needs_scroll_ = overflow_ &&
        (long_mode_ == U8G2GL_LONG_SCROLL || long_mode_ == U8G2GL_LONG_SCROLL_CIRCULAR);
    // dots measures its shortened text here too, so a frame only draws it.
    if (overflow_ && long_mode_ == U8G2GL_LONG_DOTS) {
        fit_dots(display, text);
    }
    if (long_mode_ != U8G2GL_LONG_CLIP) {
        reset_scroll();
    }
    needs_layout_ = false;
    return overflow_ != had_overflow;
}

// u8g2gl_label::render_scroll
// Marquee render path, moved unchanged from u8g2gl_scrolling_label::render().
// When the measured text fits after all (needs_scroll_ false — e.g. the font
// or width changed since the last measurement), falls back to the same
// default-centering quirk the original widget used for its static-fit case,
// preserved here rather than "cleaned up" because a move must not alter
// behaviour.
//   display — U8G2 display driver instance
//   text    — the text to draw, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per style_.valign
void u8g2gl_label::render_scroll(U8G2& display, const char* text, int16_t draw_y) {
    if (needs_scroll_) {
        // Marquee scrolling: draw with the scroll offset and set no clip. The
        // framework's clip (§11.3) — this label's bounds intersected with every
        // ancestor's — is already in force. Setting a clip of the label's own
        // bounds here, then resetting to the full display, used to replace that
        // clip, so a scrolling label inside a narrower container painted outside
        // the container (WO4 F6). The framework's clip is already exactly the
        // label's box within its ancestors, so there is nothing to narrow; a
        // widget that does need a narrower clip uses u8g2gl_nested_clip, which
        // restores the window it found.
        //
        // x_ - scroll_x_ is negative on every step once the marquee starts; it
        // wraps explicitly and U8G2 draws the visible part (u8g2gl_coord_pos()).
        display.drawUTF8(u8g2gl_coord_pos(x_ - scroll_x_), u8g2gl_coord_pos(draw_y),
                         text);
        return;
    }

    // Static text: center horizontally by default, respecting explicit style
    // alignment. Unlike render_static()'s plain "default to LEFT" rule, this
    // widget historically centered short messages unless LEFT was explicitly
    // requested — a deliberate difference for the message-board look
    // u8g2gl_scrolling_label shipped with, moved unchanged.
    // Centred, it is the lit span that is centred (centred_x()).
    int16_t draw_x = x_;
    if (style_.align == U8G2GL_ALIGN_RIGHT) {
        draw_x = static_cast<int16_t>(x_ + (w_ - message_width_));
    } else if (style_.align == U8G2GL_ALIGN_CENTER ||
               !(style_.has(U8G2GL_STYLE_ALIGN) && style_.align == U8G2GL_ALIGN_LEFT)) {
        draw_x = centred_x(message_width_, u8g2gl_text_left_bearing(display, text));
    }
    display.drawUTF8(u8g2gl_coord_pos(draw_x), u8g2gl_coord_pos(draw_y), text);
}

// u8g2gl_label::aligned_x
// Where a text of the given width starts, per style_.align: the widget's left,
// its lit span centred in it, or its last lit column on the widget's last. A
// text wider than the widget starts left of it under centre and right; the
// clip cuts what overhangs.
//   width   — the text's drawn width (u8g2gl_text_drawn_width()), in pixels
//   bearing — where its ink starts (u8g2gl_text_left_bearing()); centre only
int16_t u8g2gl_label::aligned_x(int width, int bearing) const {
    if (style_.align == U8G2GL_ALIGN_CENTER) {
        return centred_x(width, bearing);
    }
    if (style_.align == U8G2GL_ALIGN_RIGHT) {
        return static_cast<int16_t>(x_ + (w_ - width));
    }
    return x_;
}

// u8g2gl_label::centred_x
// Centres the lit span, bearing to width, rather than origin to width: the
// drawn width counts the first glyph's left bearing on the left only, so
// centring by it alone would sit the ink right of centre. A text with no
// bearing is placed as it always was.
//   width   — the text's drawn width, in pixels
//   bearing — where its ink starts, from its origin
int16_t u8g2gl_label::centred_x(int width, int bearing) const {
    return static_cast<int16_t>(x_ + u8g2gl_text_centred_offset(w_, width, bearing));
}

// u8g2gl_label::render_static
// Non-marquee render path for clip and dots. Draws once; the framework's
// ambient clip window (§11.3) — already set before render() is called, per
// u8g2gl_obj::render()'s contract — hard-clips it at the bounds, which is all
// "clip" needs to do. A dots text that overflows is drawn shortened, by
// render_dots(); a dots text that fits draws exactly as clip does.
//   display — U8G2 display driver instance
//   text    — the text to draw, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per style_.valign
//   dots    — true under U8G2GL_LONG_DOTS
void u8g2gl_label::render_static(U8G2& display, const char* text, int16_t draw_y, bool dots) {
    if (dots && overflow_) {
        render_dots(display, text, draw_y);
        return;
    }

    // clip has no measurement (Step 2 skips it), so it uses the live width;
    // dots always measures in Step 2, so message_width_ is current.
    const int text_width = dots ? message_width_ : u8g2gl_text_drawn_width(display, text);

    // drawUTF8 is used rather than drawStr for full UTF-8 Unicode character
    // support. Under clip, centred or right-aligned text wider than the label
    // starts left of it, so this origin can be negative: see u8g2gl_coord_pos().
    const int bearing = style_.align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, text) : 0;
    display.drawUTF8(u8g2gl_coord_pos(aligned_x(text_width, bearing)), u8g2gl_coord_pos(draw_y), text);
}

// u8g2gl_label::fit_dots
// The shortened text is measured as it is drawn: the prefix's advances, then
// the drawn width of "...", which ends the text, so it is aligned by the width
// a text that fits is aligned by, to the pixel, and its last dot ends inside
// the box.
// The prefix grows a glyph at a time, in U8G2's own decoding, and is cut only
// where a glyph is complete, so the cut can never fall inside one. Nothing is
// composed: the text itself may be in flash or a subject's storage, which this
// widget must not write to ([D-1]), and render_dots() composes what it draws.
//   display — U8G2 display driver instance, the label's font already set
//   text    — the overflowing text
void u8g2gl_label::fit_dots(U8G2& display, const char* text) {
    // --- Step 1: "..." alone, drawn whether or not any glyph fits ---
    const int ellipsis_width = u8g2gl_text_drawn_width(display, U8G2GL_LABEL_ELLIPSIS);
    dots_bytes_ = 0;
    dots_width_ = static_cast<int16_t>(ellipsis_width);
    if (ellipsis_width > w_) {
        // Not even "..." fits: render_dots() draws it from the left.
        return;
    }

    // --- Step 2: Grow the prefix a whole glyph at a time while it fits ---
    // Adding a glyph adds its advance, which U8G2 fonts do not make negative,
    // so the first glyph that does not fit ends the search. The decoder ends
    // the text at a newline too, as drawUTF8() does.
    u8g2_t* u8g2 = display.getU8g2();
    u8x8_utf8_init(u8g2_GetU8x8(u8g2));
    int prefix_width = 0;
    for (size_t end = 0;;) {
        const uint16_t encoding = u8x8_utf8_next(u8g2_GetU8x8(u8g2), static_cast<uint8_t>(text[end]));
        if (encoding == U8G2GL_UTF8_END) {
            break;
        }
        ++end;
        if (encoding == U8G2GL_UTF8_PENDING) {
            continue;
        }
        if (end > U8G2GL_LABEL_DOTS_PREFIX_MAX) {
            // The bound: the prefix ends at the last whole glyph within it.
            break;
        }
        prefix_width += u8g2_GetGlyphWidth(u8g2, encoding);
        if (prefix_width + ellipsis_width > w_) {
            break;
        }
        dots_bytes_ = static_cast<uint8_t>(end);
        dots_width_ = static_cast<int16_t>(prefix_width + ellipsis_width);
    }
}

// u8g2gl_label::render_dots
// Composes the cached prefix and "..." on this call's stack and draws them
// aligned by the width fit_dots() measured. When "..." alone is wider than the
// widget there is nothing to align: it starts at the widget's left and the
// clip cuts its end, so the start of the ellipsis is what shows.
//   display — U8G2 display driver instance
//   text    — the text, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per style_.valign
void u8g2gl_label::render_dots(U8G2& display, const char* text, int16_t draw_y) {
    // --- Step 1: Compose the shortened text ---
    // The copy stops at a terminator as well as at dots_bytes_, so a text
    // shortened behind the cache's back cannot be read past its end.
    char shortened[U8G2GL_LABEL_DOTS_BUFFER_SIZE];
    size_t n = 0;
    while (n < dots_bytes_ && text[n] != '\0') {
        shortened[n] = text[n];
        ++n;
    }
    std::memcpy(shortened + n, U8G2GL_LABEL_ELLIPSIS, sizeof(U8G2GL_LABEL_ELLIPSIS));

    // --- Step 2: Align it, and draw it ---
    const int bearing = style_.align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, shortened) : 0;
    const int16_t draw_x = (dots_width_ > w_) ? x_ : aligned_x(dots_width_, bearing);
    display.drawUTF8(u8g2gl_coord_pos(draw_x), u8g2gl_coord_pos(draw_y), shortened);
}

// u8g2gl_label::render_animation_update
// Targeted redraw for marquee animation while the main loop is blocked.
// No-op outside the two scrolling modes — clip and dots have nothing to
// animate. Moved unchanged from u8g2gl_scrolling_label.
//
// This path and ui_handler()'s tick() both advance the same schedule, and that
// is safe: a step moves next_due_ms_ past `now`, so whichever call comes second
// in the same millisecond finds nothing due and takes no step. One due time can
// never advance the marquee twice.
//   display — U8G2 display driver instance
//   now_ms  — current system timestamp in milliseconds
void u8g2gl_label::render_animation_update(U8G2& display, uint32_t now_ms) {
    if (long_mode_ != U8G2GL_LONG_SCROLL && long_mode_ != U8G2GL_LONG_SCROLL_CIRCULAR) {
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
            if (style_.font != nullptr) {
                display.setFont(style_.font);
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
