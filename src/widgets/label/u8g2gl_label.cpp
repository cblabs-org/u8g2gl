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
 * Purpose: Implements u8g2gl_label: what it draws, how wide that is, and how
 *          clip and dots treat a text wider than the box. Zero-copy: the widget
 *          holds a const char* rather than a buffer, so no text is duplicated
 *          in RAM. Nothing here may name the scrolling class or its code
 *          (u8g2gl_scroll_label.cpp): that is what keeps a design with no
 *          scrolling label from linking it.
 *
 *          What it draws is decided in one place, current_text(): a bound
 *          subject's text when bind_text() is active, otherwise the literal
 *          set_text() text.
 *
 *          dots shortens an overflowing text to whole glyphs and "..." and
 *          aligns the result, still without a copy in the object: the prefix
 *          length is measured once per change (fit_dots()) and each render
 *          composes the prefix and "..." on its own stack (render_dots()).
 *
 * Description: Text and mode accessors, the shared measurement, which raises
 *              OVERFLOW_CHANGED, render and its clip and dots paths, and the
 *              text widths every widget that places text measures by.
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
 * - u8g2gl_label: text that is clipped or shortened
 *
 *     Text:
 *     - set_text(), get_text(), refresh_text(), current_text()
 *     - invalidate_text():     Force a re-measure on the next render
 *     - on_text_binding_changed() [u8g2gl_obj]
 *     - get_valign()
 *
 *     Long mode:
 *     - set_long_mode(), get_long_mode()
 *     - change_long_mode():    Store a mode of either kind, and re-measure
 *
 *     Lifecycle:
 *     - on_size_changed(), on_font_changed(), render() [u8g2gl_obj]
 *
 *     Render paths:
 *     - measure():             Width and overflow, once per change
 *     - draw_text(), render_dots()
 *     - aligned_x(), centred_x(): Where an aligned text starts
 *     - fit_dots():            The longest prefix that fits with "..."
 */
#include "widgets/label/u8g2gl_label.h"
#include "core/u8g2gl_coord.h"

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

// What design_spec §18 states, held on the targets it is about: every supported
// one has 4-byte pointers.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_label) == 36,
              "a u8g2gl_label is no longer 36 bytes on a 32-bit target (design_spec §18)");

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

// u8g2gl_label
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_label::u8g2gl_label() = default;

// u8g2gl_label::set_text
// Stores pointer to the text string and invalidates measured layout if it
// actually changed. Zero-copy: does not duplicate string data or allocate
// memory.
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
// The drawn text changed: its measured width is stale, and a frame is
// scheduled to measure and draw the new one.
void u8g2gl_label::invalidate_text() {
    needs_layout_ = true;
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
// Reads the resolved style: the look's value, an applied style's, or the
// default.
u8g2gl_valign_t u8g2gl_label::get_valign() const {
    return get_resolved_style().valign;
}

// u8g2gl_label::set_long_mode
//   mode — clip or dots; the scrolling modes are u8g2gl_scroll_label's
void u8g2gl_label::set_long_mode(u8g2gl_long_mode_t mode) {
    change_long_mode(mode);
}

u8g2gl_long_mode_t u8g2gl_label::get_long_mode() const {
    return static_cast<u8g2gl_long_mode_t>(long_mode_);
}

// u8g2gl_label::change_long_mode
// Changes overflow handling, guarded on the value actually changing. A real
// change forces remeasurement on the next render: what the previous mode
// measured (clip fits no dots, for one) may not serve the new mode.
//   mode — a u8g2gl_long_mode_t or a u8g2gl_scroll_mode_t, whose values differ
void u8g2gl_label::change_long_mode(uint8_t mode) {
    if (mode == long_mode_) {
        return;
    }
    long_mode_ = mode;
    needs_layout_ = true;
    mark_dirty();
}

// u8g2gl_label::on_size_changed
// A new width or height invalidates the overflow decision and the dots fit.
void u8g2gl_label::on_size_changed() {
    needs_layout_ = true;
    mark_dirty();
}

// u8g2gl_label::on_font_changed
// The width, the overflow decision and the dots fit were all taken in the old
// font.
void u8g2gl_label::on_font_changed() {
    needs_layout_ = true;
}

// u8g2gl_label::render
// Resolves, measures and places the text, then draw_text() draws it.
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
    const u8g2gl_style style = get_resolved_style();
    const uint8_t content_color = begin_inverted_box(display, style);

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
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    display.setDrawColor(content_color);
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // --- Step 3: Measure text once per content/font/mode/size change ---
    // Under the font just set, so measuring adds no U8G2 state change: a frame
    // that measures issues the same calls as one that does not. A bound text
    // keeps the cache honest through on_text_binding_changed(), which
    // invalidates it on every change, so a bound label pays the measurement
    // once per change, not once per frame.
    const bool overflow_changed = needs_layout_ && measure(display, text);

    // --- Step 4: Place the glyph box vertically, per the resolved valign ---
    // The y coordinate is the top of the glyph box: the framework's state
    // guard, u8g2gl_state_saver, establishes that position around every
    // render (§11.3). getAscent() is positive, getDescent() negative, so
    // (ascent - descent) gives total glyph box height. A label with no height
    // has no box to place the text in, so every value draws at its y, as
    // centring always has. The centre's integer division rounds as it always
    // has, so `center` is unchanged to the pixel.
    int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    int y_offset = 0;
    if (h_ > 0) {
        if (style.valign == U8G2GL_VALIGN_BOTTOM) {
            y_offset = h_ - font_height;
        } else if (style.valign == U8G2GL_VALIGN_CENTER) {
            y_offset = (h_ - font_height) / 2;
        }
        // U8G2GL_VALIGN_TOP: the glyph box's top is the label's top.
    }
    int16_t draw_y = static_cast<int16_t>(y_ + y_offset);

    // --- Step 5: Draw it as the mode says ---
    draw_text(display, text, draw_y, style);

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
// The width decides everything that depends on the text: overflow (reported in
// every mode, so even clip measures once per change) and dots' shortened text.
// Measured once per change rather than per frame.
//   display — U8G2 display driver instance, the label's font set
//   text    — the text; nullptr or "" measures as 0 px wide
bool u8g2gl_label::measure(U8G2& display, const char* text) {
    const bool had_overflow = overflow_;
    const bool empty = text == nullptr || text[0] == '\0';
    message_width_ = empty ? 0 : static_cast<int16_t>(u8g2gl_text_drawn_width(display, text));
    overflow_ = (w_ > 0) && (message_width_ > w_);
    // dots measures its shortened text here too, so a frame only draws it.
    if (overflow_ && long_mode_ == U8G2GL_LONG_DOTS) {
        fit_dots(display, text);
    }
    // Every mode but clip asks for one more frame after measuring. A marquee
    // needs it to start; dots has always drawn it, and frames are part of what
    // a design's timing is tested against. clip has nothing to follow up.
    if (long_mode_ != U8G2GL_LONG_CLIP) {
        mark_dirty();
    }
    needs_layout_ = false;
    return overflow_ != had_overflow;
}

// u8g2gl_label::aligned_x
// Where a text of the given width starts, per its alignment: the widget's left,
// its lit span centred in it, or its last lit column on the widget's last. A
// text wider than the widget starts left of it under centre and right; the
// clip cuts what overhangs.
//   width   — the text's drawn width (u8g2gl_text_drawn_width()), in pixels
//   bearing — where its ink starts (u8g2gl_text_left_bearing()); centre only
//   align   — the resolved style's alignment
int16_t u8g2gl_label::aligned_x(int width, int bearing, u8g2gl_align_t align) const {
    if (align == U8G2GL_ALIGN_CENTER) {
        return centred_x(width, bearing);
    }
    if (align == U8G2GL_ALIGN_RIGHT) {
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

// u8g2gl_label::draw_text
// The still text, for clip and dots. Draws once; the framework's ambient clip
// window (§11.3), already set before render() is called, hard-clips it at the
// bounds, which is all "clip" needs to do. A dots text that overflows is drawn
// shortened, by render_dots(); one that fits draws exactly as clip does.
//   display — U8G2 display driver instance
//   text    — the text to draw, already resolved by render()
//   draw_y  — the glyph box's top y, placed by render() per the style's valign
//   style   — the resolved style render() draws with
void u8g2gl_label::draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
    const bool dots = long_mode_ == U8G2GL_LONG_DOTS;
    if (dots && overflow_) {
        render_dots(display, text, draw_y, style);
        return;
    }

    // dots has just measured this text; clip takes its width as it draws.
    const int text_width = dots ? message_width_ : u8g2gl_text_drawn_width(display, text);

    // drawUTF8 is used rather than drawStr for full UTF-8 Unicode character
    // support. Under clip, centred or right-aligned text wider than the label
    // starts left of it, so this origin can be negative: see u8g2gl_coord_pos().
    const int bearing = style.align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, text) : 0;
    display.drawUTF8(u8g2gl_coord_pos(aligned_x(text_width, bearing, style.align)), u8g2gl_coord_pos(draw_y), text);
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
//   draw_y  — the glyph box's top y, placed by render() per the style's valign
//   style   — the resolved style render() draws with
void u8g2gl_label::render_dots(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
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
    const int bearing = style.align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, shortened) : 0;
    const int16_t draw_x = (dots_width_ > w_) ? x_ : aligned_x(dots_width_, bearing, style.align);
    display.drawUTF8(u8g2gl_coord_pos(draw_x), u8g2gl_coord_pos(draw_y), shortened);
}
