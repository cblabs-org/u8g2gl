/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/clock/u8g2gl_clock.cpp
 *
 * Purpose: Implements the digital clock widget. Ports the right-aligned
 *          column formatting, dual-font baseline alignment, and 1Hz colon
 *          blink logic from legacy ClockWidget while adhering to U8G2GL's
 *          strict zero-heap allocation discipline ([D-1], [PD-3]). Eliminates
 *          TimeManager dependency injection; epoch seconds are provided directly
 *          to set_time() or via subject binding — normally a subject a
 *          u8g2gl_wall_clock keeps current, which is why tick() schedules only
 *          the blink, phase-locked to each change of the time (§11.1).
 *
 *          The digit columns are fixed ("00"-wide, from getUTF8Width()), so
 *          they do not move as the time changes. The group they make is
 *          aligned as a label aligns its text (design_spec §6.3, runtime
 *          0.26.0): by what "00" draws in its first and last columns, its lit
 *          span centred or its drawn width ending on the box's last column.
 *
 * Description: Implementation of u8g2gl_clock methods: the constructor,
 *              set_format, set_secondary_font, set_blink, set_time, get_format,
 *              get_secondary_font, is_blink_enabled, get_time, is_colon_visible,
 *              tick and the time report it makes (MINUTE_CHANGED and
 *              TIME_UNKNOWN), render, and render_animation_update.
 *
 * Implements:
 * File scope:
 * - U8G2GL_CLOCK_BLINK_HALF_MS:        Half the colon's blink cycle
 *
 * - u8g2gl_clock: the digital clock
 *
 *     Configuration:
 *     - set_format(), get_format(), set_secondary_font(), get_secondary_font()
 *     - set_blink(), is_blink_enabled(), is_colon_visible()
 *
 *     Time:
 *     - set_time(), get_time(), bind_time()
 *     - on_time_changed():     The binding's observer callback
 *     - report_time():         Raise MINUTE_CHANGED or TIME_UNKNOWN
 *
 *     Lifecycle:
 *     - tick(), render(), render_animation_update() [u8g2gl_obj]
 */
#include "widgets/clock/u8g2gl_clock.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_format_private.h"
#include "core/u8g2gl_helpers.h"
#include "widgets/label/u8g2gl_label.h"

// Half the colon's blink cycle: shown for this long, then hidden for as long.
static constexpr uint32_t U8G2GL_CLOCK_BLINK_HALF_MS = 500;

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// u8g2gl_clock::u8g2gl_clock
// Initialises the packed flags, which as bit-fields take no default member
// initialisers in C++17: colon shown, blink on, a blink cycle due to start,
// and nothing yet reported.
u8g2gl_clock::u8g2gl_clock()
    : show_colon_(1), blink_enabled_(1), blink_restart_(1), reported_(REPORTED_NOTHING), reported_minute_(0) {}

// u8g2gl_clock::set_format
// Selects between HH:MM and HH:MM:SS display modes.
//   fmt — clock format enum value
void u8g2gl_clock::set_format(u8g2gl_clock_format_t fmt) {
    if (format_ != fmt) {
        format_ = fmt;
        mark_dirty();
    }
}

// u8g2gl_clock::set_secondary_font
// Configures optional typography for seconds digits.
//   font — pointer to U8G2 font array, or nullptr to use primary font
void u8g2gl_clock::set_secondary_font(const uint8_t* font) {
    if (secondary_font_ != font) {
        secondary_font_ = font;
        mark_dirty();
    }
}

// u8g2gl_clock::set_blink
// Toggles the 1Hz colon blink animation.
// Resetting show_colon_ ensures the colon is immediately visible when blink is
// disabled; re-enabling restarts the blink phase on the next tick.
//   enable — true to blink every 500ms, false for solid colon
void u8g2gl_clock::set_blink(bool enable) {
    if (blink_enabled_ != enable) {
        blink_enabled_ = enable;
        show_colon_ = true;
        blink_restart_ = true;
        mark_dirty();
    }
}

// u8g2gl_clock::set_time
// Updates the clock with epoch seconds, and locks the blink to the change: the
// colon is shown now and the next toggle is scheduled from the next tick. A
// wall clock publishes on each second boundary, so the colon then appears with
// every new second instead of drifting against it on a free-running phase.
// The restart is taken up by tick() rather than here because tick() is where
// this widget learns the time; the binding fires from a timer inside the same
// ui_handler() call, so that tick's `now` is the instant the second changed.
//   epoch_seconds — total seconds since epoch (or midnight), or
//                   U8G2GL_TIME_UNKNOWN
void u8g2gl_clock::set_time(uint32_t epoch_seconds) {
    if (epoch_seconds_ != epoch_seconds) {
        epoch_seconds_ = epoch_seconds;
        show_colon_ = true;
        blink_restart_ = true;
        mark_dirty();
    }
}

// u8g2gl_clock::bind_time
// Binds the displayed time to a time subject through the base object's shared
// pool, so it is counted like every other binding ([D-21]).
//   subject — time subject to observe; must outlive this clock
bool u8g2gl_clock::bind_time(u8g2gl_subject_time_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_TIME, &u8g2gl_clock::on_time_changed);
}

// u8g2gl_clock::on_time_changed
// Observer callback registered only by bind_time(), which is why the downcast
// from the handle's u8g2gl_obj* to u8g2gl_clock* is safe. Delegates to
// set_time() so the change guard and mark_dirty() live in one place.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_clock::on_time_changed(void* binding) {
    auto* clock = static_cast<u8g2gl_clock*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_time_base*>(binding_subject(binding));
    if (!clock || !subject) {
        return;
    }
    clock->set_time(subject->get());
}

// u8g2gl_clock::get_format
// Queries active display format.
u8g2gl_clock_format_t u8g2gl_clock::get_format() const {
    return format_;
}

// u8g2gl_clock::get_secondary_font
// Queries secondary font pointer.
const uint8_t* u8g2gl_clock::get_secondary_font() const {
    return secondary_font_;
}

// u8g2gl_clock::is_blink_enabled
// Queries whether colon blinking is enabled.
bool u8g2gl_clock::is_blink_enabled() const {
    return blink_enabled_;
}

// u8g2gl_clock::get_time
// Queries stored epoch seconds.
uint32_t u8g2gl_clock::get_time() const {
    return epoch_seconds_;
}

// u8g2gl_clock::is_colon_visible
// Queries current visibility state of the colon.
bool u8g2gl_clock::is_colon_visible() const {
    return show_colon_;
}

// u8g2gl_clock::tick
// The colon blink, and nothing else: the time itself arrives through
// set_time() or the binding, normally from a u8g2gl_wall_clock's timer, which
// supplies the per-second deadline. Scheduled by due time, the rule the label's
// scroll uses: the next toggle is due 500 ms after the previous DUE time, and a
// call 500 ms or more late toggles once and resyncs from now rather than
// toggling repeatedly to catch up. Never returns 0.
//   now_ms — current system timestamp in milliseconds
uint32_t u8g2gl_clock::tick(uint32_t now_ms) {
    // --- Step 0: Report the time shown, if it differs from the last report ---
    // First, so it happens with blink off and with the time unknown too.
    report_time();

    // --- Step 1: Nothing to schedule with blink off or the time unknown ---
    // An unknown time shows a steady "--:--"; a blinking colon between dashes
    // would suggest a clock that is running. The colon is already up: both
    // set_blink() and set_time() show it whenever they change anything.
    if (!blink_enabled_ || epoch_seconds_ == U8G2GL_TIME_UNKNOWN) {
        return U8G2GL_IDLE;
    }

    // --- Step 2: Restart the phase after a time change or (re-)enable ---
    // set_time() has already shown the colon; it stays up for a half period.
    if (blink_restart_) {
        blink_restart_ = false;
        next_blink_due_ms_ = now_ms + U8G2GL_CLOCK_BLINK_HALF_MS;
        return U8G2GL_CLOCK_BLINK_HALF_MS;
    }

    // --- Step 3: Not yet due: report the time left, which is at least 1 ---
    // Difference arithmetic, so the comparison survives the tick wrapping.
    const int32_t late = static_cast<int32_t>(now_ms - next_blink_due_ms_);
    if (late < 0) {
        return static_cast<uint32_t>(-late);
    }

    // --- Step 4: Toggle, and schedule from the due time ---
    show_colon_ = !show_colon_;
    mark_dirty();
    if (static_cast<uint32_t>(late) >= U8G2GL_CLOCK_BLINK_HALF_MS) {
        next_blink_due_ms_ = now_ms + U8G2GL_CLOCK_BLINK_HALF_MS;
    } else {
        next_blink_due_ms_ += U8G2GL_CLOCK_BLINK_HALF_MS;
    }
    // On time, the due time is now + (500 - late) with late < 500, so this is
    // always at least 1.
    return next_blink_due_ms_ - now_ms;
}

// u8g2gl_clock::report_time
// The clock's child events. Detected by comparison, here in tick(), and never
// in set_time(): a time is often set where no tree is in scope (the binding's
// first call at init, a wall clock's timer while this screen is off), and an
// event offered there would reach nobody. Comparing against the last report
// instead means such a time is reported on the first tick on screen, and a
// change that has been undone by then is not reported at all. The report is
// recorded only once it has been offered, so a tick outside any scope (a test
// calling tick() directly) leaves it to be offered by a later one.
void u8g2gl_clock::report_time() {
    if (epoch_seconds_ == U8G2GL_TIME_UNKNOWN) {
        // Only a known, reported time becoming unknown is an event; a clock
        // that starts unknown is not reported until its time is known.
        if (reported_ == REPORTED_KNOWN) {
            if (offer_child_event(U8G2GL_TRIGGER_TIME_UNKNOWN)) {
                reported_ = REPORTED_UNKNOWN;
            }
        } else {
            reported_ = REPORTED_UNKNOWN;
        }
        return;
    }
    // The minute of the day is exactly the minute shown: the same HH:MM a
    // day apart looks the same, so it is no change.
    const uint16_t minute = static_cast<uint16_t>((epoch_seconds_ % 86400u) / 60u);
    if (reported_ == REPORTED_KNOWN && reported_minute_ == minute) {
        return;
    }
    if (offer_child_event(U8G2GL_TRIGGER_MINUTE_CHANGED)) {
        reported_ = REPORTED_KNOWN;
        reported_minute_ = minute & 0x7FFu;
    }
}

// u8g2gl_clock::render
// Draws formatted clock with right-aligned digit columns and dual-font baseline alignment.
//   display — U8G2 display driver instance
void u8g2gl_clock::render(U8G2& display) {
    // --- Step 1: Apply primary font and styling ---
    const u8g2gl_style style = get_resolved_style();
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    // Inverted, the box is filled and the digits clear it (begin_inverted_box()).
    display.setDrawColor(begin_inverted_box(display, style));
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // --- Step 2: Decompose epoch seconds using integer arithmetic ---
    // Format two-digit strings into stack buffers (no heap allocation). An
    // unknown time renders every field as "--": it goes through the same
    // columns below, each right-aligned in a "00"-wide slot, so the layout does
    // not jump when the time arrives.
    char hour_str[3] = "--";
    char min_str[3] = "--";
    char sec_str[3] = "--";
    if (epoch_seconds_ != U8G2GL_TIME_UNKNOWN) {
        uint32_t day_seconds = epoch_seconds_ % 86400;
        uint8_t hours = static_cast<uint8_t>(day_seconds / 3600);
        uint8_t minutes = static_cast<uint8_t>((day_seconds % 3600) / 60);
        uint8_t seconds = static_cast<uint8_t>(day_seconds % 60);
        u8g2gl_format_unsigned(hour_str, sizeof(hour_str), hours, 2);
        u8g2gl_format_unsigned(min_str, sizeof(min_str), minutes, 2);
        u8g2gl_format_unsigned(sec_str, sizeof(sec_str), seconds, 2);
    }

    // --- Step 3: Measure widths for right-aligned digit columns ---
    // Right-aligning digit columns within a fixed "00" width prevents jitter
    // when glyphs with different advance widths change (e.g. "11" vs "00").
    int hour_w = static_cast<int>(display.getUTF8Width(hour_str));
    int min_w = static_cast<int>(display.getUTF8Width(min_str));
    int colon_w = static_cast<int>(display.getUTF8Width(":"));
    int max_hour_w = static_cast<int>(display.getUTF8Width("00"));
    int max_min_w = static_cast<int>(display.getUTF8Width("00"));

    // What "00" draws, for aligning the group below: where its ink starts in
    // the hours column, and where it ends in the last column, which is the
    // minutes' unless the seconds' (measured in their font, below).
    const int first_bearing = u8g2gl_text_left_bearing(display, "00");
    int last_column_w = max_min_w;
    int last_drawn_w = u8g2gl_text_drawn_width(display, "00");

    int sec_w = 0;
    int max_sec_w = 0;
    int max_sec_colon_w = 0;

    if (format_ == U8G2GL_CLOCK_HH_MM_SS) {
        if (secondary_font_ != nullptr) {
            display.setFont(secondary_font_);
        }
        sec_w = static_cast<int>(display.getUTF8Width(sec_str));
        max_sec_w = static_cast<int>(display.getUTF8Width("00"));
        max_sec_colon_w = static_cast<int>(display.getUTF8Width(":"));
        last_column_w = max_sec_w;
        last_drawn_w = u8g2gl_text_drawn_width(display, "00");
        if (secondary_font_ != nullptr && style.font != nullptr) {
            display.setFont(style.font); // Restore primary font for hours/minutes
        }
    }

    // --- Step 4: Calculate total footprint and horizontal positioning ---
    // 2px total padding per colon (1px left + 1px right)
    int actual_w = max_hour_w + colon_w + max_min_w + 2;
    if (format_ == U8G2GL_CLOCK_HH_MM_SS) {
        actual_w += max_sec_colon_w + max_sec_w + 2;
    }

    // The group is aligned as a label aligns its text (design_spec §6.3), by
    // what "00" draws: its drawn width ends where the last column's "00" ink
    // ends, and its lit span starts at the hours column's "00" bearing. It is
    // measured on "00", not on the time shown, so the columns do not move as
    // the time changes. getUTF8Width()'s footprint counted the bearing twice:
    // right-aligned, the ink ended short of the box's last column.
    const int group_drawn_w = actual_w - last_column_w + last_drawn_w;
    int16_t start_x = x_;
    if (style.align == U8G2GL_ALIGN_CENTER) {
        start_x = static_cast<int16_t>(x_ + u8g2gl_text_centred_offset(w_, group_drawn_w, first_bearing));
    } else if (style.align == U8G2GL_ALIGN_RIGHT) {
        start_x = static_cast<int16_t>(x_ + (w_ - group_drawn_w));
    }

    // --- Step 5: Compute vertical centering and baseline alignment ---
    // The y coordinate is the top of the glyph box: the framework's state guard,
    // u8g2gl_state_saver, establishes that position around every render
    // (§11.3). (ascent - descent) gives total glyph box height.
    int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    int16_t draw_y = static_cast<int16_t>(y_ + ((h_ > font_height) ? (h_ - font_height) / 2 : 0));

    // Digits sit on the baseline, and fonts differ in how far their descenders
    // hang below it (helvB12 4 px, helvR08 2 px). Lining up the bottoms of the
    // two descender boxes therefore leaves the smaller font's digits low by the
    // difference. In that position a glyph's baseline is y + ascent, so aligning
    // the ascents puts both fonts' digits on one baseline. The main digits'
    // centring above is untouched; only the seconds origin moves.
    int16_t sec_draw_y = draw_y;
    if (format_ == U8G2GL_CLOCK_HH_MM_SS && secondary_font_ != nullptr) {
        int main_ascent = static_cast<int>(display.getAscent());
        display.setFont(secondary_font_);
        int sec_ascent = static_cast<int>(display.getAscent());
        sec_draw_y = static_cast<int16_t>(draw_y + (main_ascent - sec_ascent));
        if (style.font != nullptr) {
            display.setFont(style.font);
        }
    }

    // --- Step 6: Draw hours ---
    // Every text origin below goes through u8g2gl_coord_pos(): a right- or
    // centre-aligned clock wider than its bounds starts left of them, and U8G2
    // draws the visible part of text whose origin arrives wrapped.
    int h_offset = max_hour_w - hour_w;
    display.drawUTF8(u8g2gl_coord_pos(start_x + h_offset), u8g2gl_coord_pos(draw_y),
                     hour_str);
    int16_t current_x = static_cast<int16_t>(start_x + max_hour_w + 1);

    // --- Step 7: Draw colon (subject to blink visibility) ---
    if (show_colon_) {
        display.drawUTF8(u8g2gl_coord_pos(current_x), u8g2gl_coord_pos(draw_y), ":");
    }
    current_x = static_cast<int16_t>(current_x + colon_w + 1);

    // --- Step 8: Draw minutes ---
    int m_offset = max_min_w - min_w;
    display.drawUTF8(u8g2gl_coord_pos(current_x + m_offset), u8g2gl_coord_pos(draw_y),
                     min_str);
    current_x = static_cast<int16_t>(current_x + max_min_w + 1);

    // --- Step 9: Draw seconds (if HH_MM_SS format) ---
    if (format_ == U8G2GL_CLOCK_HH_MM_SS) {
        if (secondary_font_ != nullptr) {
            display.setFont(secondary_font_);
        }

        // Seconds colon is always visible (non-blinking), centered in slot
        int s_colon_w = static_cast<int>(display.getUTF8Width(":"));
        int s_col_offset = (max_sec_colon_w - s_colon_w) / 2;
        display.drawUTF8(u8g2gl_coord_pos(current_x + s_col_offset),
                         u8g2gl_coord_pos(sec_draw_y), ":");
        current_x = static_cast<int16_t>(current_x + max_sec_colon_w + 1);

        // Seconds digits right-aligned in max_sec_w slot
        int s_offset = max_sec_w - sec_w;
        display.drawUTF8(u8g2gl_coord_pos(current_x + s_offset),
                         u8g2gl_coord_pos(sec_draw_y), sec_str);
    }
}

// u8g2gl_clock::render_animation_update
// Redraws and pushes changed region during blocked execution loops.
//   display — U8G2 display driver instance
//   now_ms  — current system timestamp in milliseconds
void u8g2gl_clock::render_animation_update(U8G2& display, uint32_t now_ms) {
    // Outside ui_handler(), so the tick's child events need their own scope.
    const u8g2gl_event_scope event_scope;
    bool old_colon = show_colon_;
    tick(now_ms);

    if (show_colon_ != old_colon) {
        // Clear and redraw inside own bounds under the render wrapper's state
        // guard ([D-5], §11.3)
        u8g2gl_repaint_object(display, *this);

        // Hardware partial update
        u8g2gl_partial_refresh(display, x_, y_, w_, h_);
    }
}
