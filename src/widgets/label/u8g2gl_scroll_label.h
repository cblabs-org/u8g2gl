/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_scroll_label.h
 *
 * Purpose: The label whose text can scroll: u8g2gl_label, plus the marquee of
 *          `long_mode="scroll"` and `"scroll_circular"` ([D-19]) and what times
 *          it. A class of its own so that only a design that scrolls a label
 *          links the marquee's code and carries its state.
 *
 *          The element is still `<u8g2gl_label>`: the label's manifest names
 *          this class for the scrolling modes, and the generator constructs it
 *          when a label's mode is one of them or is not known when generating.
 *          C++ may turn such a label's scrolling off and on. Hand-written code
 *          that scrolls a label declares one of these.
 *
 * Description: Declaration of u8g2gl_scroll_label: the mode setter for both
 *              kinds of mode, scroll configuration, and the tick, measuring
 *              and drawing overrides that move the text.
 *
 * Exported Classes:
 * - u8g2gl_scroll_label_base: The class it derives from: u8g2gl_label in firmware.
 * - u8g2gl_scroll_label: A label whose text can scroll, inheriting from u8g2gl_label.
 *
 *     Overflow:
 *     - set_long_mode():         Select clip / dots / scroll / scroll_circular
 *     - get_long_mode():         Query the current mode, of either kind
 *
 *     Scroll configuration (meaningful only under a scrolling long_mode):
 *     - set_scroll_px_per_sec(): Set scroll speed in pixels per second
 *     - get_scroll_px_per_sec(): Query the scroll speed
 *     - set_initial_delay_ms():  Set delay before scrolling starts
 *     - get_initial_delay_ms():  Query that delay
 *     - set_static_dwell_ms():   Set dwell duration for text that fits
 *     - get_static_dwell_ms():   Query that dwell
 *     - is_scroll_finished():    Whether a fitting text's dwell has elapsed
 *     - reset_scroll():          Rewind scroll offset and reset timers
 *
 *     Lifecycle (overrides):
 *     - tick():                  Advance marquee state; idle outside scroll modes [u8g2gl_obj]
 *     - render_animation_update(): Targeted partial refresh during blocked loop [u8g2gl_obj]
 *
 *     Child events it raises, besides u8g2gl_label's:
 *     - SCROLL_CYCLE:            A scrolling mode's cycle, or a fitting text's
 *                                dwell, completed (from tick())
 */
#ifndef U8G2GL_SCROLL_LABEL_H
#define U8G2GL_SCROLL_LABEL_H

#include <cstdint>
#include "core/u8g2gl_types.h"
#include "widgets/label/u8g2gl_label.h"

// The editor builds every label as one class, so there a scrolling label can
// wrap too. Firmware's holds nothing for it.
#ifdef U8G2GL_EDITOR
#include "widgets/label/u8g2gl_wrap_label.h"
using u8g2gl_scroll_label_base = u8g2gl_wrap_label;
#else
using u8g2gl_scroll_label_base = u8g2gl_label;
#endif

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A u8g2gl_label whose text can scroll.
 *
 * Starts in `long_mode="clip"`, as a u8g2gl_label does, and draws as one until
 * given a scrolling mode. Costs 16 bytes of RAM more than a u8g2gl_label on a
 * 32-bit target.
 */
class u8g2gl_scroll_label : public u8g2gl_scroll_label_base {
public:
    /** @brief Default constructor; the marquee's defaults are on its setters. */
    u8g2gl_scroll_label();

    // --- Overflow ([D-19]) ---

    using u8g2gl_scroll_label_base::set_long_mode;

    /**
     * @brief Draw a still text: `clip` or `dots`, as u8g2gl_label does
     *        (u8g2gl_label::set_long_mode()). Stops any scrolling.
     * @param mode U8G2GL_LONG_CLIP or U8G2GL_LONG_DOTS.
     */
    void set_long_mode(u8g2gl_long_mode_t mode);

    /**
     * @brief Scroll a text wider than the widget.
     *
     * `U8G2GL_LONG_SCROLL` and `U8G2GL_LONG_SCROLL_CIRCULAR` share the same
     * marquee mechanics but diverge in what happens once the text reaches an
     * end — matching LVGL exactly (`LV_LABEL_LONG_SCROLL` bounces,
     * `LV_LABEL_LONG_SCROLL_CIRCULAR` wraps continuously), because §1.4 makes
     * that familiarity a goal:
     *
     * - `U8G2GL_LONG_SCROLL` **reverses**: it scrolls left until the text's
     *   far edge reaches the widget's opposite bound, dwells there for
     *   `static_dwell_ms` (the same property that governs the static-fit
     *   dwell — one timing concept, not two), then scrolls back to the
     *   origin, dwells again, and repeats indefinitely. Because it never
     *   terminates, is_scroll_finished() always reports `false` for it — the
     *   same answer as `U8G2GL_LONG_SCROLL_CIRCULAR`, for the same reason:
     *   there is nothing for a message-rotation controller to wait on when a
     *   mode is designed to run forever.
     * - `U8G2GL_LONG_SCROLL_CIRCULAR` **wraps**: it scrolls left continuously,
     *   re-entering smoothly from the right edge once the text has fully
     *   exited, and never signals completion — it is meant to loop forever
     *   with no external controller watching it.
     *
     * Text that fits is drawn still, centred unless `align="left"` or
     * `"right"` was set. Changing the mode marks the frame dirty, and rewinds
     * the marquee, if the value actually changes.
     *
     * @param mode U8G2GL_LONG_SCROLL or U8G2GL_LONG_SCROLL_CIRCULAR.
     */
    void set_long_mode(u8g2gl_scroll_mode_t mode);

    /**
     * @brief Query the current mode.
     * @return A u8g2gl_long_mode_t or a u8g2gl_scroll_mode_t value: a plain
     *         number, because it may be either. Compare it with U8G2GL_LONG_*.
     */
    uint8_t get_long_mode() const;

    // --- Scroll configuration ---
    // Used only under a scrolling mode; stored in every mode, so turning
    // scrolling off and on keeps the speed and timing.

    /**
     * @brief Set scroll speed in pixels per second.
     * @param px Speed in pixels per second (default: 25).
     */
    void set_scroll_px_per_sec(uint8_t px);

    /**
     * @brief Query configured scroll speed.
     * @return Speed in pixels per second.
     */
    uint8_t get_scroll_px_per_sec() const;

    /**
     * @brief Set initial pause delay before scrolling animation begins.
     * @param ms Delay in milliseconds (default: 3000).
     */
    void set_initial_delay_ms(uint16_t ms);

    /**
     * @brief Query initial pause delay.
     * @return Initial delay in milliseconds.
     */
    uint16_t get_initial_delay_ms() const;

    /**
     * @brief Set dwell timeout for text that fits (no scrolling needed) before
     *        signaling completion.
     *
     * Under a scrolling long_mode a fitting text completes a cycle every
     * dwell, each one offering SCROLL_CYCLE to the label's ancestors; a dwell
     * of 0 completes once, then the label idles until its text, mode or size
     * changes.
     *
     * @param ms Dwell timeout in milliseconds past initial delay (default: 5000).
     */
    void set_static_dwell_ms(uint16_t ms);

    /**
     * @brief Query static dwell timeout.
     * @return Dwell timeout in milliseconds.
     */
    uint16_t get_static_dwell_ms() const;

    // --- Query ---

    /**
     * @brief Query whether a scroll cycle or static dwell has completed.
     *
     * Under U8G2GL_LONG_SCROLL and U8G2GL_LONG_SCROLL_CIRCULAR alike: always
     * false — both modes run their marquee indefinitely (one reversing, one
     * wrapping; see set_long_mode()), so neither has a cycle to signal as
     * finished. For text that fits (no scroll needed), true once the first
     * dwell has expired, and it stays true while later dwells repeat (each
     * offering SCROLL_CYCLE, which is how a C++ extension hears every cycle of
     * either mode). Meaningless outside a scrolling long_mode.
     *
     * @return true if the cycle or dwell has finished, false otherwise.
     */
    bool is_scroll_finished() const;

    /**
     * @brief Rewind scroll offset to origin and restart timing delays.
     */
    void reset_scroll();

    // --- Lifecycle ---

    /**
     * @brief Advance marquee animation state and report next deadline.
     *
     * Outside U8G2GL_LONG_SCROLL / U8G2GL_LONG_SCROLL_CIRCULAR this always
     * returns U8G2GL_IDLE — clip and dots are static text and never animate.
     *
     * Scrolling is scheduled by due time: a step happens when
     * `now_ms` has reached the due time, the next due time follows the previous
     * one by exactly 1000 / speed ms (remainder carried, so the rate is exact),
     * and a call more than one interval late takes a single step and restarts
     * the schedule rather than bursting. The returned deadline is the time to
     * the next due time and is never 0. Clock arithmetic is wrap-safe.
     *
     * Offers SCROLL_CYCLE to the label's ancestors (u8g2gl_obj::on_child_event())
     * once per cycle: when `scroll_circular` text wraps round, when `scroll`
     * text arrives back at its start, and when a fitting text completes a
     * dwell, every `static_dwell_ms`. The count restarts, from the initial
     * delay, when the text, mode or size changes. A fitting text therefore
     * keeps waking the loop once per dwell rather than going idle.
     *
     * @param now_ms Current timestamp in milliseconds.
     * @return Milliseconds until next tick deadline (>= 1), or U8G2GL_IDLE.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Targeted redraw for marquee animation while the main loop is blocked.
     *
     * No-op outside U8G2GL_LONG_SCROLL / U8G2GL_LONG_SCROLL_CIRCULAR. Advances
     * tick state, clears own bounding box, re-renders, and pushes updated
     * pixels via u8g2gl_partial_refresh().
     *
     * Runs outside u8g2gl_render_object(), so it clips the re-render to the
     * label's **own** bounds (through u8g2gl_apply_clip()) and resets the clip
     * to the full display afterwards. It cannot intersect with ancestors — it
     * has no access to the screen's arrays.
     *
     * @param display U8G2 display context to draw into.
     * @param now_ms  Current timestamp in milliseconds.
     */
    void render_animation_update(U8G2& display, uint32_t now_ms) override;

protected:
    /** @brief The text changed: also restart a finished dwell. */
    void invalidate_text() override;

    /** @brief The label was resized: also rewind the marquee, so a label that
     *         now overflows starts scrolling and one that now fits stops. */
    void on_size_changed() override;

    /** @brief Also decides whether the text scrolls, and rewinds it. */
    bool measure(U8G2& display, const char* text) override;

    /** @brief Draws the marquee under a scrolling mode, else as u8g2gl_label. */
    void draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) override;

    // --- Shared with u8g2gl_turned_scroll_label ---

    /**
     * @brief Advances the marquee, as tick() describes.
     * @param now_ms  Current system millisecond timestamp.
     * @param extent  How much of the text the box shows, in screen pixels.
     * @param message How long the text is, in screen pixels.
     */
    uint32_t advance(uint32_t now_ms, int16_t extent, int16_t message);

    /** @brief Whether the text is a marquee: a scrolling mode, and too long to fit. */
    bool is_moving() const { return needs_scroll_; }

    /** @brief The alignment a text that is not moving is drawn by: under a
     *         scrolling mode, centred unless `right` or an explicit `left`. */
    u8g2gl_align_t still_align(const u8g2gl_style& style) const;

private:
    // u8g2gl_scroll_label::is_scrolling_mode
    // Whether the mode is one of the two that scroll.
    bool is_scrolling_mode() const;

    // u8g2gl_scroll_label::render_scroll
    // Marquee render path for both scrolling modes.
    //   display — U8G2 display driver instance
    //   text    — the text to draw, resolved by render()
    //   draw_y  — the glyph box's top y, placed per the style's valign, already computed
    //   style   — the resolved style this frame draws with
    void render_scroll(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style);

    // u8g2gl_scroll_label::schedule
    // Stores the next due time and returns the delay to report: always >= 1,
    // wrap-safe. See the .cpp for why this is the single exit for deadlines.
    //   now_ms — the time passed to tick()
    //   due_ms — when the next step or dwell end should happen
    uint32_t schedule(uint32_t now_ms, uint32_t due_ms);

    // Ordered largest-alignment-first: sixteen bytes with no padding.
    uint32_t next_due_ms_ = 0;            ///< When the next step, or the end of the dwell, is due

protected:
    int16_t scroll_x_ = 0;                ///< How far the marquee has moved, in screen pixels

private:
    uint16_t initial_delay_ms_ = 3000;    ///< Milliseconds before scroll begins
    uint16_t static_dwell_ms_ = 5000;     ///< Milliseconds before static text finishes
    uint8_t scroll_px_per_sec_ = 25;      ///< Marquee speed in pixels per second
    uint8_t step_rem_ = 0;                ///< Carried remainder of 1000 / speed, so the rate is exact
    bool needs_scroll_ = false;           ///< True if a scrolling mode's text width > widget width
    bool scroll_finished_ = false;        ///< True when a fitting text's dwell completes
    bool timing_started_ = false;         ///< False until the first tick after a reset sets next_due_ms_
    bool scroll_forward_ = true;          ///< U8G2GL_LONG_SCROLL only: true while advancing away
                                           ///< from the origin, false while reversing back to it;
                                           ///< unused by scroll_circular's wrap.
};

#endif // U8G2GL_SCROLL_LABEL_H
