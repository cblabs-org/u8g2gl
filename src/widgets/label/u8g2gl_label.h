/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_label.h
 *
 * Purpose: The single text widget. Displays string literals and bound text
 *          subjects, with overflow behaviour selected by `long_mode`
 *          ([D-19], design_spec.md §6.3) rather than by choosing between two
 *          widget classes. PR-3R WO2 absorbed the former
 *          u8g2gl_scrolling_label here as `long_mode="scroll_circular"`'s
 *          continuous-wrap marquee. PR-3R WO2b corrected `long_mode="scroll"`
 *          itself to reverse at each end, per design_spec.md §6 and [D-19] —
 *          it had inherited the wrap mechanic by mistake; see
 *          set_long_mode() for the full account.
 *
 *          Designed without internal string buffers to eliminate RAM
 *          duplication on constrained microcontrollers; text is referenced by
 *          pointer from code flash or subject storage. A bound subject
 *          (bind_text(), inherited) is read when the label renders and wins
 *          over the literal text; an int subject is formatted into a buffer on
 *          render()'s stack, never into the object (PR-04 WO10b). The scroll-state
 *          members below are the accepted cost of the merge — every label now
 *          carries them, whether it scrolls or not — see [D-19]'s cost
 *          analysis for why that is cheap in practice.
 *
 * Description: Declarations for the u8g2gl_label widget class: text and
 *              overflow-mode accessors, marquee scroll configuration, and the
 *              style-driven rendering and tick lifecycles.
 *
 * Exported Functions:
 * - u8g2gl_text_drawn_width(): A text's drawn width, origin to last lit column, which the label measures by
 * - u8g2gl_text_left_bearing(): Where a text's ink starts, which centring adds to the drawn width
 * - u8g2gl_text_centred_offset(): Where a centred text's origin goes, its lit span centred
 *
 * Exported Classes:
 * - u8g2gl_label: The framework's text display widget, inheriting from u8g2gl_obj.
 *
 *     Content:
 *     - set_text():              Set pointer to text string (zero-copy)
 *     - get_text():              Retrieve the literal text pointer
 *     - refresh_text():          The text pointed at changed in place; re-measure
 *     - on_text_binding_changed(): Re-measure when a bound subject changes [u8g2gl_obj]
 *
 *     Vertical alignment:
 *     - set_valign():            (inherited style setter) top, centre or bottom of the box
 *     - get_valign():            Query the resolved vertical alignment
 *
 *     Overflow:
 *     - set_long_mode():         Select clip / dots / scroll / scroll_circular
 *     - get_long_mode():         Query the current overflow mode
 *
 *     Scroll configuration (meaningful only under a scrolling long_mode):
 *     - set_scroll_px_per_sec(): Set scroll speed in pixels per second
 *     - get_scroll_px_per_sec(): Query the scroll speed
 *     - set_initial_delay_ms():  Set delay before scrolling starts
 *     - get_initial_delay_ms():  Query that delay
 *     - set_static_dwell_ms():   Set dwell duration for text that fits
 *     - get_static_dwell_ms():   Query that dwell
 *     - is_scroll_finished():    Whether a scroll cycle or dwell has elapsed
 *     - reset_scroll():          Rewind scroll offset and reset timers
 *
 *     Lifecycle (overrides):
 *     - tick():                  Advance marquee state; idle outside scroll modes [u8g2gl_obj]
 *     - render():                Draw text per the resolved long_mode [u8g2gl_obj]
 *     - render_animation_update(): Targeted partial refresh during blocked loop [u8g2gl_obj]
 *
 *     Child events it raises (u8g2gl_obj::on_child_event()):
 *     - SCROLL_CYCLE:            A scrolling mode's cycle, or a fitting text's
 *                                dwell, completed (from tick())
 *     - OVERFLOW_CHANGED:        Its text started or stopped being wider than
 *                                its box (from the measurement in render())
 *
 * Exported Constants:
 * - U8G2GL_LABEL_DOTS_PREFIX_MAX: The longest prefix dots keeps before "...", in bytes
 */
#ifndef U8G2GL_LABEL_H
#define U8G2GL_LABEL_H

#include <cstdint>
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_types.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief The most bytes of its text a `long_mode="dots"` label draws before
 *        its "...".
 *
 * A label holds no copy of its text ([D-1]), so each render composes the
 * shortened text, prefix then "...", in a stack buffer of this many bytes plus
 * four. 64 holds a 256 px label of 4 px glyphs. A box that would hold a longer
 * prefix ends its text after the last whole glyph within this many bytes, and
 * the shorter result is aligned as any shortened text is.
 */
static constexpr uint8_t U8G2GL_LABEL_DOTS_PREFIX_MAX = 64;

/**
 * @brief A text's drawn width: from the text's origin to its last lit column,
 *        plus one, in the display's current font.
 *
 * Every width a label measures is this one: overflow, the marquee's extent,
 * alignment and dots' shortened text. It is the advances of every glyph but
 * the last, plus the last glyph's x offset and bitmap width; a last glyph
 * with no bitmap (a space) counts by its advance. It is decoded by the decoder
 * drawUTF8() uses, so it ends where drawing ends, at a terminator or a newline.
 *
 * It is neither the advance sum drawUTF8() returns, which counts the last
 * glyph's trailing space, so right-aligned text would end short of its box's
 * last column and centred text sit left; nor getUTF8Width(), which adds the
 * first glyph's left bearing a second time, so in a font whose glyphs have one
 * a text measures wider than it draws and a label sized to it shortens it. A
 * text's left bearing is counted once, as drawn: from the origin. A
 * u8g2gl_glyph measures by it too, being placed as a one-character label is.
 *
 * @param display The display, its font set.
 * @param text    A terminated UTF-8 text; not nullptr.
 * @return The width in pixels; 0 for an empty text.
 */
int u8g2gl_text_drawn_width(U8G2& display, const char* text);

/**
 * @brief Where a text's ink starts, from its origin: its first glyph's x
 *        offset (left bearing), in the display's current font.
 *
 * A label centres a text's **lit span**, from this column to its drawn width
 * (u8g2gl_text_drawn_width()), so the lit pixels sit centred in the box
 * whatever the first glyph's bearing; centring by the drawn width alone would
 * count the bearing on one side only. Fit, dots and right alignment use the
 * drawn width; left alignment uses neither. A first glyph with no bitmap (a
 * space) or none at all gives 0.
 *
 * @param display The display, its font set.
 * @param text    A terminated UTF-8 text; not nullptr.
 * @return The bearing in pixels; may be negative for a glyph that overhangs left.
 */
int u8g2gl_text_left_bearing(U8G2& display, const char* text);

/**
 * @brief How far into a box a centred text's origin goes: its lit span,
 *        `bearing` to `width`, centred, an odd spare column to the right.
 *
 * When the lit span fits, its left margin is half the spare columns, rounded
 * down, and the origin sits `bearing` left of the ink; for a text with no
 * bearing that is `(box_width - width) / 2`, as before. A lit span wider than
 * the box starts at `(box_width - bearing - width) / 2`, left of the box, and
 * the clip cuts what overhangs. The label and u8g2gl_glyph both centre by it.
 *
 * @param box_width The box's width.
 * @param width     The text's drawn width (u8g2gl_text_drawn_width()).
 * @param bearing   Where its ink starts (u8g2gl_text_left_bearing()).
 * @return The origin's offset from the box's left; negative when it overhangs.
 */
inline int u8g2gl_text_centred_offset(int box_width, int width, int bearing) {
    const int lit = width - bearing;
    return lit <= box_width ? (box_width - lit) / 2 - bearing : (box_width - bearing - width) / 2;
}

/**
 * @brief The framework's text display widget.
 *
 * Renders static or bound text on monochrome U8G2 displays. Holds only a
 * pointer to the string (`text_`) to guarantee zero-copy operation and minimal
 * memory footprint. Styling (font, draw color, font mode, alignment and
 * vertical alignment) is inherited from the base `u8g2gl_obj` style
 * definition; overflow behaviour is this class's own `long_mode` property
 * ([D-19]).
 */
class u8g2gl_label : public u8g2gl_obj {
public:
    /**
     * @brief Default constructor.
     *
     * Constructs a label with null text, `long_mode="clip"`, default object
     * coordinates and flags, and the marquee defaults documented on
     * set_scroll_px_per_sec() / set_initial_delay_ms() / set_static_dwell_ms().
     * Required by the §13.7 declarative instantiation contract.
     */
    u8g2gl_label() = default;

    // --- Content ---

    /**
     * @brief Set the text string to be displayed.
     *
     * Stores the pointer directly without copying or allocating memory. The
     * caller (or owning subject) must ensure the buffer remains valid while in
     * use. A pointer that actually changes invalidates measured layout (so
     * `dots` and the scrolling modes remeasure on the next render), resets
     * scroll-finished state, and marks the object dirty; re-setting the same
     * pointer is a no-op.
     *
     * @param text Pointer to null-terminated UTF-8 string, or nullptr to clear.
     */
    void set_text(const char* text);

    /**
     * @brief Retrieve the literal text pointer.
     *
     * The literal only: while bind_text() is active the label draws the bound
     * subject instead, and this still returns whatever set_text() stored.
     *
     * @return Pointer to null-terminated UTF-8 string, or nullptr if none set.
     */
    const char* get_text() const;

    /**
     * @brief The text this label points at has changed in place: re-measure
     *        it, restart a finished dwell, and mark the label dirty.
     *
     * A label holds a pointer, never a copy ([D-1]), so a class that rewrites
     * the buffer it handed to set_text() changes what is drawn without the
     * label knowing; and set_text() with the same pointer is a no-op by
     * design, so it cannot be used to say so. This is how to say so: `dots`
     * and the scrolling modes re-measure on the next render (which rewinds
     * the marquee, and offers OVERFLOW_CHANGED if the text started or stopped
     * overflowing), a finished cycle or dwell starts over, and a frame is
     * scheduled. A bound subject needs no call: its own notification does
     * the same.
     */
    void refresh_text();

    // --- Vertical alignment ---
    // set_valign() is u8g2gl_obj's style setter, inherited: `valign` is a style
    // property (§10) as `align` is, so a `<style>` may set it, and the label's
    // own setting wins over a style's. The label is the one element that
    // draws by it.
    //
    // | Value                 | The glyph box (ascent to descent)           |
    // |-----------------------|---------------------------------------------|
    // | U8G2GL_VALIGN_TOP     | Its top at the label's top edge             |
    // | U8G2GL_VALIGN_CENTER  | Centred in the label's height. **Default.** |
    // | U8G2GL_VALIGN_BOTTOM  | Its bottom at the label's bottom edge       |

    /**
     * @brief Query the vertical alignment the label draws by.
     *
     * The glyph box is the font's reference height, which the framework sets
     * to cover every glyph the font can draw (u8g2gl_state_saver), so `top`
     * and `bottom` are exact for any text and do not move as the text changes.
     * It applies in every long_mode, the marquee and the ellipsis included.
     * A box shorter than the glyph box is overhung at the bottom under `top`,
     * at the top under `bottom`, and at both under `center`; the clip keeps
     * the overhang inside the label.
     *
     * @return The resolved style's `valign`: the label's own set_valign(), else
     *         a style's, else U8G2GL_VALIGN_CENTER.
     */
    u8g2gl_valign_t get_valign() const;

    // --- Overflow ([D-19]) ---

    /**
     * @brief Select how text wider than the widget is handled.
     *
     * | Value               | Behaviour                                        |
     * |---------------------|---------------------------------------------------|
     * | U8G2GL_LONG_CLIP    | Hard clip at the widget bounds. **Default.**       |
     * | U8G2GL_LONG_DOTS    | Whole glyphs and an ellipsis, aligned; see below.  |
     * | U8G2GL_LONG_SCROLL  | Marquee; see below.                                |
     * | U8G2GL_LONG_SCROLL_CIRCULAR | Marquee that never signals completion.     |
     *
     * `U8G2GL_LONG_DOTS`, when the text is wider than the widget, draws the
     * longest prefix of **whole UTF-8 glyphs** whose drawn width with "..."
     * after it (u8g2gl_text_drawn_width()) fits the widget's width, then "...", and
     * aligns that shortened text by
     * `align` as a text that fits is aligned: so no glyph is cut, and nothing
     * of a centred or right-aligned text is lost off the left. When not even
     * "..." fits, it is drawn from the widget's left and the clip cuts it. The
     * prefix is at most U8G2GL_LABEL_DOTS_PREFIX_MAX bytes. A text that fits
     * draws as under `U8G2GL_LONG_CLIP`.
     *
     * There is no `wrap` value. U8G2GL labels are single-line by design — there
     * is no runtime layout pass to re-flow a second line into ([D-7]) — so a
     * user arriving from LVGL Pro, where `long_mode` includes `LV_LABEL_LONG_WRAP`,
     * will meet this omission. It is deliberate, not an oversight.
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
     *   mode is designed to run forever. (PR-3R WO2 originally moved
     *   `u8g2gl_scrolling_label`'s continuous-wrap behaviour onto this value
     *   and latched completion on the first wrap; WO2b corrected both — the
     *   design spec's semantics table always specified reversing, and only
     *   the old widget's wrap survives under `scroll_circular` below.)
     * - `U8G2GL_LONG_SCROLL_CIRCULAR` **wraps**: it scrolls left continuously,
     *   re-entering smoothly from the right edge once the text has fully
     *   exited, and never signals completion — it is meant to loop forever
     *   with no external controller watching it.
     *
     * Changing the mode marks the frame dirty and invalidates measured layout
     * if the value actually changes.
     *
     * @param mode One of the U8G2GL_LONG_* values above.
     */
    void set_long_mode(u8g2gl_long_mode_t mode);

    /**
     * @brief Query the current overflow mode.
     * @return The value last passed to set_long_mode(), or U8G2GL_LONG_CLIP.
     */
    u8g2gl_long_mode_t get_long_mode() const;

    // --- Scroll configuration ---
    // Meaningful only when long_mode is U8G2GL_LONG_SCROLL or
    // U8G2GL_LONG_SCROLL_CIRCULAR; stored unconditionally so switching modes
    // at runtime does not lose a previously configured speed or timing.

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
     * @brief Render the label into the U8G2 display buffer.
     *
     * Applies resolved styling (font, draw color, font mode), places the text
     * vertically per set_valign(), and draws per the resolved
     * `long_mode` — see set_long_mode() for what each value does.
     *
     * Sets no clip window in any mode, including the marquee: every mode relies
     * on the clip u8g2gl_render_object() has already set (§11.3), which bounds
     * the label by its ancestors as well as itself. Called directly, outside
     * that wrapper, it draws unclipped.
     *
     * Measures the text once per change of text, font, mode or size, in every
     * mode (clip measures only for this), and after drawing offers
     * OVERFLOW_CHANGED to the label's ancestors when the text has started or
     * stopped being wider than the box.
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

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
    /**
     * @brief A bound subject changed (or was just bound): invalidate the
     *        measured width, as set_text() does, and mark the frame dirty.
     *
     * Without this a `dots` or scrolling label would draw a new bound value
     * against the previous value's width — an ellipsis on text that now fits,
     * or a marquee that stops short.
     */
    void on_text_binding_changed() override;

    /**
     * @brief The label was resized: its cached overflow decision is stale.
     *
     * Marks the layout for re-measurement and rewinds the marquee, so a label
     * that now overflows starts scrolling and one that now fits stops.
     */
    void on_size_changed() override;

private:
    // u8g2gl_label::current_text
    // The text drawn now: the bound subject's when bind_text() is active,
    // otherwise the literal. The one place that decision is made.
    //   buffer — stack scratch for a formatted int subject
    const char* current_text(char (&buffer)[U8G2GL_BOUND_TEXT_BUFFER_SIZE]) const;

    // u8g2gl_label::invalidate_text
    // Mark the measured width stale, restart a finished dwell, mark dirty.
    void invalidate_text();

    // u8g2gl_label::render_scroll
    // Marquee render path for U8G2GL_LONG_SCROLL / U8G2GL_LONG_SCROLL_CIRCULAR,
    // extracted so render()'s per-mode dispatch stays a single switch rather
    // than one long function mixing three unrelated drawing strategies.
    //   display — U8G2 display driver instance
    //   text    — the text to draw, resolved by render()
    //   draw_y  — the glyph box's top y, placed per style_.valign, already computed
    void render_scroll(U8G2& display, const char* text, int16_t draw_y);

    // u8g2gl_label::render_static
    // Non-marquee render path shared by clip and dots: draws once, aligned
    // per style_.align, relying on the framework's ambient clip window (§11.3)
    // to hard-clip at the bounds. A dots text that overflows draws its
    // shortened text instead, through render_dots().
    //   display — U8G2 display driver instance
    //   text    — the text to draw, resolved by render()
    //   draw_y  — the glyph box's top y, placed per style_.valign, already computed
    //   dots    — true under U8G2GL_LONG_DOTS
    void render_static(U8G2& display, const char* text, int16_t draw_y, bool dots);

    // u8g2gl_label::render_dots
    // Draws an overflowing dots text: the cached whole-glyph prefix and "...",
    // composed on the stack and aligned by dots_width_.
    //   display — U8G2 display driver instance
    //   text    — the text, resolved by render(); the prefix is its first dots_bytes_
    //   draw_y  — the glyph box's top y, placed per style_.valign, already computed
    void render_dots(U8G2& display, const char* text, int16_t draw_y);

    // u8g2gl_label::fit_dots
    // Measures, once per change, the longest whole-glyph prefix of `text` that
    // fits the widget's width with "..." after it, into dots_bytes_ and
    // dots_width_. Called from render()'s measurement, the label's font set.
    //   display — U8G2 display driver instance, for measuring
    //   text    — the overflowing text
    void fit_dots(U8G2& display, const char* text);

    // u8g2gl_label::measure
    // Takes the text's width once per change, and with it every decision that
    // depends on it: overflow, whether a scrolling mode scrolls, the dots fit.
    // The one measurement site, shared by render() and the escape hatch.
    //   display — U8G2 display driver instance, its font already the label's
    //   text    — the text, resolved by the caller; nullptr or "" measures 0
    // Returns true when overflow_ changed, for OVERFLOW_CHANGED.
    bool measure(U8G2& display, const char* text);

    // u8g2gl_label::aligned_x
    // Where a text `width` px wide (drawn width) starts in the widget, per
    // style_.align; centred, its lit span from `bearing` to `width`.
    int16_t aligned_x(int width, int bearing) const;

    // u8g2gl_label::centred_x
    // Where a text starts so that its lit span, `bearing` to `width`, is
    // centred in the widget (u8g2gl_text_centred_offset()).
    int16_t centred_x(int width, int bearing) const;

    // u8g2gl_label::schedule
    // Stores the next due time and returns the delay to report: always >= 1,
    // wrap-safe. See the .cpp for why this is the single exit for deadlines.
    //   now_ms — the time passed to tick()
    //   due_ms — when the next step or dwell end should happen
    uint32_t schedule(uint32_t now_ms, uint32_t due_ms);

    // Members ordered largest-alignment-first to prevent struct padding holes:
    // pointer (8B) -> uint32_t (4B) -> int16_t/uint16_t (2B) -> uint8_t/bool (1B).
    // Measured, not estimated (§1.3): sizeof(u8g2gl_label) is 80 bytes on a
    // 64-bit host, verified PR-3R WO9 — the ordering claim above is a
    // rationale, not a substitute for checking it against a real build (see
    // docs/decisions/d19-label-long-mode.md's cost correction, where an
    // arithmetic-only +16-byte estimate had missed 8 of the actual +24).
    // next_due_ms_ through scroll_finished_ are the former
    // u8g2gl_scrolling_label's members, moved unchanged (PR-3R WO2, [D-19]).
    const char* text_ = nullptr;          ///< Zero-copy literal string pointer; a binding overrides it
    uint32_t next_due_ms_ = 0;            ///< When the next step, or the end of the dwell, is due
    int16_t scroll_x_ = 0;                ///< Current marquee horizontal pixel offset
    int16_t message_width_ = 0;           ///< The text's drawn width under the active font (u8g2gl_text_drawn_width())
    int16_t dots_width_ = 0;              ///< dots, overflowing: width of the shortened text, prefix and "..."
    uint16_t initial_delay_ms_ = 3000;    ///< Milliseconds before scroll begins
    uint16_t static_dwell_ms_ = 5000;     ///< Milliseconds before static text finishes
    uint8_t scroll_px_per_sec_ = 25;      ///< Marquee speed in pixels per second
    uint8_t step_rem_ = 0;                ///< Carried remainder of 1000 / speed, so the rate is exact
    uint8_t dots_bytes_ = 0;              ///< dots, overflowing: bytes of the whole-glyph prefix before "..."
    u8g2gl_long_mode_t long_mode_ = U8G2GL_LONG_CLIP;  ///< Overflow behaviour ([D-19])
    bool needs_scroll_ = false;           ///< True if a scrolling mode's text width > widget width
    bool needs_layout_ = true;            ///< True if text measurement is required
    bool scroll_finished_ = false;        ///< True when cycle or dwell completes
    bool timing_started_ = false;         ///< False until the first tick after a reset sets next_due_ms_
    bool overflow_ = false;               ///< True if measured text is wider than the widget
    bool scroll_forward_ = true;          ///< U8G2GL_LONG_SCROLL only: true while advancing away
                                           ///< from the origin, false while reversing back to it
                                           ///< (WO2b, [D-19]); unused by scroll_circular's wrap.
};

#endif // U8G2GL_LABEL_H
