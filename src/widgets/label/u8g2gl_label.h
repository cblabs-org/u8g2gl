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
 * Purpose: The framework's text widget: one line of text, literal or bound, in
 *          its box. Text wider than the box is clipped or shortened with "...",
 *          as `long_mode` says ([D-19], design_spec.md §6.3).
 *
 *          It does not scroll. `long_mode="scroll"` and `"scroll_circular"` need
 *          u8g2gl_scroll_label, which derives from this class and lives in its
 *          own unit, so a design whose labels all stay still links no scrolling
 *          code and pays no RAM for it. In a design the generator picks the
 *          class; hand-written code names the one it wants.
 *
 *          No internal string buffer ([D-1]): text is referenced by pointer
 *          from code flash or subject storage. A bound subject (bind_text(),
 *          inherited) is read when the label renders and wins over the literal
 *          text; an int subject is formatted into a buffer on render()'s stack,
 *          never into the object.
 *
 * Description: Declarations for the u8g2gl_label widget class: text and
 *              overflow-mode accessors, style-driven rendering, and the hooks
 *              u8g2gl_scroll_label shares its measuring and drawing through.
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
 *     Vertical alignment (a style's `valign`: top, centre or bottom of the box):
 *     - get_valign():            Query the resolved vertical alignment
 *
 *     Overflow:
 *     - set_long_mode():         Select clip or dots; another mode does not compile
 *     - get_long_mode():         Query the current overflow mode
 *
 *     Lifecycle (overrides):
 *     - render():                Draw text per the resolved long_mode [u8g2gl_obj]
 *
 *     Child events it raises (u8g2gl_obj::on_child_event()):
 *     - OVERFLOW_CHANGED:        Its text started or stopped being wider than
 *                                its box (from the measurement in render())
 *
 * Exported Constants:
 * - U8G2GL_LABEL_DOTS_PREFIX_MAX: The longest prefix dots keeps before "...", in bytes
 */
#ifndef U8G2GL_LABEL_H
#define U8G2GL_LABEL_H

#include <cstdint>
#include <type_traits>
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
 * Every width a label measures is this one: overflow, a marquee's extent,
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
 * ([D-19]). To scroll text, use u8g2gl_scroll_label; for more than one line,
 * u8g2gl_wrap_label.
 */
class u8g2gl_label : public u8g2gl_obj {
public:
    /**
     * @brief Default constructor.
     *
     * Constructs a label with null text, `long_mode="clip"`, and default object
     * coordinates and flags. Required by the §13.7 declarative instantiation contract.
     */
    u8g2gl_label();

    // --- Content ---

    /**
     * @brief Set the text string to be displayed.
     *
     * Stores the pointer directly without copying or allocating memory. The
     * caller (or owning subject) must ensure the buffer remains valid while in
     * use. A pointer that actually changes invalidates measured layout, so the
     * text is measured again on the next render, and marks the object dirty;
     * re-setting the same pointer is a no-op.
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
     *        it, and mark the label dirty.
     *
     * A label holds a pointer, never a copy ([D-1]), so a class that rewrites
     * the buffer it handed to set_text() changes what is drawn without the
     * label knowing; and set_text() with the same pointer is a no-op by
     * design, so it cannot be used to say so. This is how to say so: the
     * text is measured again on the next render (which offers OVERFLOW_CHANGED
     * if it started or stopped overflowing, and rewinds a u8g2gl_scroll_label),
     * and a frame is scheduled. A bound subject needs no call: its own
     * notification does the same.
     */
    void refresh_text();

    // --- Vertical alignment ---
    // `valign` is a style property (§10) as `align` is, so it is part of the
    // label's look and an applied style may change it. The label is the one
    // element that draws by it.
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
     * @return The resolved style's `valign`, or U8G2GL_VALIGN_CENTER if none
     *         sets it.
     */
    u8g2gl_valign_t get_valign() const;

    // --- Overflow ([D-19]) ---

    /**
     * @brief Select how text wider than the widget is handled.
     *
     * | Value               | Behaviour                                         |
     * |---------------------|---------------------------------------------------|
     * | U8G2GL_LONG_CLIP    | Hard clip at the widget bounds. **Default.**      |
     * | U8G2GL_LONG_DOTS    | Whole glyphs and an ellipsis, aligned; see below. |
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
     * To draw more than one line, use u8g2gl_wrap_label.
     *
     * Changing the mode marks the frame dirty and invalidates measured layout
     * if the value actually changes. Called through a u8g2gl_label reference to
     * a u8g2gl_scroll_label, it stops the scrolling.
     *
     * @param mode U8G2GL_LONG_CLIP or U8G2GL_LONG_DOTS.
     */
    void set_long_mode(u8g2gl_long_mode_t mode);

    /**
     * @brief Refuses a scrolling mode at compile time: this class has no
     *        scrolling code, and doing nothing would hide that.
     *
     * A template, so the message appears only where a call is written. A label
     * from a design gets the scrolling class by setting `long_mode="scroll"`
     * (or `"scroll_circular"`) on it there, after which C++ may turn scrolling
     * off and on; hand-written code declares a u8g2gl_scroll_label.
     */
    template <typename Mode,
              typename = typename std::enable_if<std::is_same<Mode, u8g2gl_scroll_mode_t>::value>::type>
    void set_long_mode(Mode) {
        static_assert(!std::is_same<Mode, u8g2gl_scroll_mode_t>::value,
                      "U8G2GL: a u8g2gl_label cannot scroll. Set long_mode=\"scroll\" on this label in the "
                      "design, or declare a u8g2gl_scroll_label");
    }

    /** @brief Refuses wrap at compile time in the same way: only a
     *         u8g2gl_wrap_label draws more than one line. */
    template <typename Mode,
              typename = typename std::enable_if<std::is_same<Mode, u8g2gl_wrap_mode_t>::value>::type, typename = void>
    void set_long_mode(Mode) {
        static_assert(!std::is_same<Mode, u8g2gl_wrap_mode_t>::value,
                      "U8G2GL: this label cannot wrap. Set long_mode=\"wrap\" on it in the design, or declare a "
                      "u8g2gl_wrap_label");
    }

    /**
     * @brief Query the current overflow mode.
     * @return The value last passed to set_long_mode(), or U8G2GL_LONG_CLIP. On
     *         a u8g2gl_scroll_label call that class's own, which also names the
     *         scrolling modes: through this one a scrolling label's value is
     *         neither enumerator.
     */
    u8g2gl_long_mode_t get_long_mode() const;

    // --- Lifecycle ---

    /**
     * @brief Render the label into the U8G2 display buffer.
     *
     * Applies resolved styling (font, draw color, font mode), places the text
     * vertically per the style's `valign`, and draws per the resolved
     * `long_mode` — see set_long_mode() for what each value does.
     *
     * Sets no clip window in any mode: every mode relies on the clip
     * u8g2gl_render_object() has already set (§11.3), which bounds the label by
     * its ancestors as well as itself. Called directly, outside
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
     * Marks the layout for re-measurement and the frame dirty.
     */
    void on_size_changed() override;

    /** @brief The label's font may be another: everything measured in the old
     *         one is stale. */
    void on_font_changed() override;

    // --- Shared with the other label classes ---
    // What a label that moves or wraps its text does differently from one that does not:
    // three virtuals, so this class's code and vtable reach none of the
    // scrolling class and a plain label links none of it.

    /** @brief The drawn text changed: its measured width is stale, so measure
     *         it again on the next render, and schedule a frame. */
    virtual void invalidate_text();

    /**
     * @brief Takes the text's width once per change, and with it every decision
     *        that depends on it: overflow, and the dots fit.
     *
     * The one measurement site, called when needs_layout_ is set, and it clears
     * that. The label's font must be the display's current one.
     *
     * @param display The display.
     * @param text    The text; nullptr or "" measures as 0 px wide.
     * @return true when overflow_ changed, for OVERFLOW_CHANGED.
     */
    virtual bool measure(U8G2& display, const char* text);

    /**
     * @brief Draws the text, its styles applied and its measurement current.
     * @param display The display.
     * @param text    The text, resolved by render(); not empty.
     * @param draw_y  The glyph box's top y, placed per the style's valign.
     * @param style   The resolved style this frame draws with.
     */
    virtual void draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style);

    /**
     * @brief The text drawn now: the bound subject's when bind_text() is
     *        active, otherwise the literal. The one place that is decided.
     * @param buffer Stack scratch for a formatted int subject.
     */
    const char* current_text(char (&buffer)[U8G2GL_BOUND_TEXT_BUFFER_SIZE]) const;

    /** @brief The width of what this label draws, in the font's own pixels: the
     *         text's, or the shortened text's when dots cut it. */
    int16_t drawn_width() const {
        return overflow_ && long_mode_ == U8G2GL_LONG_DOTS ? dots_width_ : message_width_;
    }

    /** @brief Where a text starts so that its lit span, `bearing` to `width`,
     *         is centred in the widget (u8g2gl_text_centred_offset()). */
    int16_t centred_x(int width, int bearing) const;

    /** @brief Where a text `width` px wide (drawn width) starts in the widget,
     *         per `align`; centred, its lit span from `bearing` to `width`. */
    int16_t aligned_x(int width, int bearing, u8g2gl_align_t align) const;

    /**
     * @brief Changes the mode byte, of either kind: when it differs, the text
     *        is measured again and a frame scheduled.
     */
    void change_long_mode(uint8_t mode);

private:
    // u8g2gl_label::render_dots
    // Draws an overflowing dots text: the cached whole-glyph prefix and "...",
    // composed on the stack and aligned by dots_width_.
    //   display — U8G2 display driver instance
    //   text    — the text, resolved by render(); the prefix is its first dots_bytes_
    //   draw_y  — the glyph box's top y, placed per the style's valign, already computed
    //   style   — the resolved style this frame draws with
    void render_dots(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style);

    // u8g2gl_label::fit_dots
    // Measures, once per change, the longest whole-glyph prefix of `text` that
    // fits the widget's width with "..." after it, into dots_bytes_ and
    // dots_width_. Called from measure(), the label's font set.
    //   display — U8G2 display driver instance, for measuring
    //   text    — the overflowing text
    void fit_dots(U8G2& display, const char* text);

    // Members ordered largest-alignment-first to prevent struct padding holes:
    // pointer, then int16_t, then bytes. Twelve bytes over the base on a 32-bit
    // target: 36 in all, measured by test_sizeof_report.cpp.
    const char* text_ = nullptr;          ///< Zero-copy literal string pointer; a binding overrides it

protected:
    int16_t message_width_ = 0;           ///< The text's drawn width under the active font (u8g2gl_text_drawn_width())

private:
    int16_t dots_width_ = 0;              ///< dots, overflowing: width of the shortened text, prefix and "..."
    uint8_t dots_bytes_ = 0;              ///< dots, overflowing: bytes of the whole-glyph prefix before "..."

protected:
    uint8_t long_mode_ = U8G2GL_LONG_CLIP;  ///< A u8g2gl_long_mode_t, or in a scroll label a u8g2gl_scroll_mode_t
    bool needs_layout_ = true;            ///< True if text measurement is required
    bool overflow_ = false;               ///< True if measured text is wider than the widget
};

#endif // U8G2GL_LABEL_H
