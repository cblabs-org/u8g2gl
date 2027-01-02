/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/glyph/u8g2gl_glyph.cpp
 *
 * Purpose: Implements the single font glyph display widget. Draws an individual
 *          16-bit codepoint via U8G2 drawGlyph(), respecting resolved font and
 *          style properties. Avoids heap allocations or secondary bitmap storage
 *          by using glyphs directly from compiled U8G2 font tables.
 *
 * Description: Implementation of set_glyph, get_glyph, the table and its
 *              index, tick, and render methods for the u8g2gl_glyph widget.
 *              The table is decoded where it is drawn, not cached: walking a
 *              few UTF-8 characters costs less than the RAM a cache would
 *              hold for every glyph widget, and there is nothing to keep in
 *              step with the pointer.
 *
 * Implements:
 * File scope:
 * - kMalformed:                        decode_utf8()'s result for a bad sequence
 * - decode_utf8():                     One UTF-8 character's codepoint
 * - encode_utf8():                     A codepoint as terminated UTF-8
 *
 * - u8g2gl_glyph: one font glyph
 *
 *     Content:
 *     - set_glyph(), get_glyph(), set_glyphs(), get_glyphs()
 *     - set_index(), get_index(), bind_index()
 *     - on_index_changed():    The binding's observer callback
 *     - drawn_glyph():         The codepoint render() draws
 *
 *     Lifecycle:
 *     - tick(), render() [u8g2gl_obj]
 *     - prepare():             The inverted box, the font and the colours
 *     - placed():              Where in its box the glyph goes
 */
#include "widgets/glyph/u8g2gl_glyph.h"
#include "core/u8g2gl_coord.h"
#include "widgets/label/u8g2gl_label.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

/** What decode_utf8() returns for a malformed or truncated sequence. */
constexpr uint32_t kMalformed = 0xFFFFFFFFu;

// decode_utf8
// One UTF-8 character's codepoint, advancing `text` past it. A malformed lead
// or continuation byte yields kMalformed and advances one byte, so a walk over
// bad text still ends. The terminator is never consumed.
//   text — the position to read from; moved past the character read
uint32_t decode_utf8(const char*& text) {
    const auto lead = static_cast<uint8_t>(*text);
    int extra = 0;
    uint32_t codepoint = 0;
    if (lead < 0x80) {
        codepoint = lead;
    } else if ((lead & 0xE0) == 0xC0) {
        codepoint = lead & 0x1F;
        extra = 1;
    } else if ((lead & 0xF0) == 0xE0) {
        codepoint = lead & 0x0F;
        extra = 2;
    } else if ((lead & 0xF8) == 0xF0) {
        codepoint = lead & 0x07;
        extra = 3;
    } else {
        ++text;
        return kMalformed;
    }
    ++text;
    for (int i = 0; i < extra; ++i) {
        const auto next = static_cast<uint8_t>(*text);
        if ((next & 0xC0) != 0x80) {
            return kMalformed;  // Truncated: the terminator or a new lead stays unread.
        }
        codepoint = (codepoint << 6) | (next & 0x3F);
        ++text;
    }
    return codepoint;
}

// encode_utf8
// A 16-bit codepoint as UTF-8 into `out`, terminated, for measuring it as
// U8G2 measures a label's text.
//   codepoint — the glyph
//   out       — at least four bytes
void encode_utf8(uint16_t codepoint, char* out) {
    if (codepoint < 0x80) {
        out[0] = static_cast<char>(codepoint);
        out[1] = '\0';
    } else if (codepoint < 0x800) {
        out[0] = static_cast<char>(0xC0 | (codepoint >> 6));
        out[1] = static_cast<char>(0x80 | (codepoint & 0x3F));
        out[2] = '\0';
    } else {
        out[0] = static_cast<char>(0xE0 | (codepoint >> 12));
        out[1] = static_cast<char>(0x80 | ((codepoint >> 6) & 0x3F));
        out[2] = static_cast<char>(0x80 | (codepoint & 0x3F));
        out[3] = '\0';
    }
}

}  // namespace

// u8g2gl_glyph
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_glyph::u8g2gl_glyph() = default;

// u8g2gl_glyph::set_glyph
// Assigns 16-bit glyph codepoint and flags the object as dirty.
//   codepoint — character or symbol index (0 to clear)
void u8g2gl_glyph::set_glyph(uint16_t codepoint) {
    glyph_ = codepoint;
    mark_dirty();
}

// u8g2gl_glyph::get_glyph
// Accessor for the active glyph codepoint.
// Returns 0 if no glyph has been assigned.
uint16_t u8g2gl_glyph::get_glyph() const {
    return glyph_;
}

// u8g2gl_glyph::set_glyphs
// Keeps the table's pointer, never a copy ([D-1]), and flags a redraw.
//   table — UTF-8 glyphs, one per character, or nullptr for none
void u8g2gl_glyph::set_glyphs(const char* table) {
    glyphs_ = table;
    mark_dirty();
}

// u8g2gl_glyph::get_glyphs
// Accessor for the table pointer.
const char* u8g2gl_glyph::get_glyphs() const {
    return glyphs_;
}

// u8g2gl_glyph::set_index
// Chooses the table's glyph. An unchanged index schedules no frame (§11.2), so
// a subject re-notifying the same value costs nothing.
//   index — zero-based; outside the table draws nothing
void u8g2gl_glyph::set_index(int32_t index) {
    if (index == index_) {
        return;
    }
    index_ = index;
    mark_dirty();
}

// u8g2gl_glyph::get_index
// Accessor for the index.
int32_t u8g2gl_glyph::get_index() const {
    return index_;
}

// u8g2gl_glyph::bind_index
// Registers the observer that applies an int subject's value as the index.
//   subject — the subject; an enum subject holds its value's index
bool u8g2gl_glyph::bind_index(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_glyph::on_index_changed);
}

// u8g2gl_glyph::on_index_changed
// Observer callback registered only by bind_index(), so the downcast is safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_glyph::on_index_changed(void* binding) {
    auto* glyph = static_cast<u8g2gl_glyph*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (!glyph || !subject) {
        return;
    }
    glyph->set_index(subject->get());
}

// u8g2gl_glyph::drawn_glyph
// The codepoint render() draws: the table's index-th character when a table is
// set, otherwise the single codepoint. Walks the table from its start.
// Returns 0 when nothing is drawn.
uint16_t u8g2gl_glyph::drawn_glyph() const {
    // --- Step 1: No table: the single codepoint ---
    if (glyphs_ == nullptr) {
        return glyph_;
    }
    if (index_ < 0) {
        return 0;
    }

    // --- Step 2: Walk to the index-th character ---
    const char* cursor = glyphs_;
    for (int32_t i = 0; i < index_; ++i) {
        if (*cursor == '\0') {
            return 0;
        }
        (void)decode_utf8(cursor);
    }
    if (*cursor == '\0') {
        return 0;  // Past the table's end.
    }

    // --- Step 3: Its codepoint, if U8G2 can draw it and it is not a space ---
    const uint32_t codepoint = decode_utf8(cursor);
    if (codepoint == kMalformed || codepoint > 0xFFFFu || codepoint == ' ') {
        return 0;
    }
    return static_cast<uint16_t>(codepoint);
}

// u8g2gl_glyph::tick
// Static widget lifecycle: returns U8G2GL_IDLE as glyphs do not animate.
// Enables low-power MCU sleep hinting ([D-15]).
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_glyph::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_glyph::render
// Draws the glyph onto the display according to resolved styling and coordinates.
//   display — U8G2 display driver instance
void u8g2gl_glyph::render(U8G2& display) {
    const u8g2gl_style style = get_resolved_style();
    const uint16_t codepoint = prepare(display, style);
    if (codepoint == 0) {
        return;
    }
    // The origin wraps explicitly; U8G2's glyph renderer clips a glyph partly
    // off the left or top edge to its visible part — see u8g2gl_coord_pos().
    const place at = placed(display, style, codepoint, w_, h_, 1);
    display.drawGlyph(u8g2gl_coord_pos(x_ + at.x), u8g2gl_coord_pos(y_ + at.y), codepoint);
}

// u8g2gl_glyph::prepare
// Everything before the glyph itself: the inverted box, the font and the colours.
//   display — U8G2 display driver instance
//   style   — the resolved style
// Returns the codepoint to draw, or 0 for none.
uint16_t u8g2gl_glyph::prepare(U8G2& display, const u8g2gl_style& style) {
    // --- Step 1: Early exit if nothing is drawn ---
    // The inverted look fills the box first, as the label's does, so a
    // highlighted glyph with nothing to show still shows its box.
    const uint8_t content_color = begin_inverted_box(display, style);
    const uint16_t codepoint = drawn_glyph();
    if (codepoint == 0) {
        return 0;
    }

    // --- Step 2: Apply resolved styles ---
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    display.setDrawColor(content_color);
    display.setFontMode(static_cast<uint8_t>(style.font_mode));
    return codepoint;
}

// u8g2gl_glyph::placed
// Places it as a one-character label is: the same arithmetic as u8g2gl_label,
// the glyph's width as the label measures the character's UTF-8, as it is drawn
// (u8g2gl_text_drawn_width()), its box's height as the font's ascent less its
// descent, with the font position at the top (u8g2gl_state_saver, §11.3).
// An axis with no extent has nothing to place against: the glyph draws at
// the widget's own x or y, as it always did.
//   display   — U8G2 display driver instance, the font set
//   style     — the resolved style
//   codepoint — the glyph, not 0
//   w, h      — the box to place it in
//   scale     — how large it is drawn: 1 or 2
u8g2gl_glyph::place u8g2gl_glyph::placed(U8G2& display, const u8g2gl_style& style, uint16_t codepoint, int w, int h,
                                         int scale) {
    char encoded[4];
    encode_utf8(codepoint, encoded);
    place at;
    const int width = u8g2gl_text_drawn_width(display, encoded) * scale;
    const int height = (static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent())) * scale;
    if (w > 0) {
        if (style.align == U8G2GL_ALIGN_CENTER) {
            // Its lit span centred, from its left bearing, as the label centres.
            at.x = u8g2gl_text_centred_offset(w, width, u8g2gl_text_left_bearing(display, encoded) * scale);
        } else if (style.align == U8G2GL_ALIGN_RIGHT) {
            at.x = w - width;
        }
    }
    if (h > 0) {
        if (style.valign == U8G2GL_VALIGN_BOTTOM) {
            at.y = h - height;
        } else if (style.valign == U8G2GL_VALIGN_CENTER) {
            at.y = (h - height) / 2;
        }
    }
    return at;
}
