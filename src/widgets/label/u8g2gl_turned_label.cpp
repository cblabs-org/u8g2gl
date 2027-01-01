/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_turned_label.cpp
 *
 * Purpose: Implementation of u8g2gl_turned_label.
 *
 * Description: u8g2gl_label measures and draws; this class shows it a box
 *              as long as the text may be, and draws inside a u8g2gl_turn_scope.
 *
 * Implements:
 * - u8g2gl_turned_label: a label, turned or enlarged
 *     - set_rotation(), get_rotation(), set_scale(), get_scale()
 *     - measure():   Against the extent along the text
 *     - draw_text(): Where the text starts, then the base's drawing, turned
 */
#include "widgets/label/u8g2gl_turned_label.h"

#ifndef U8G2GL_EDITOR  // where u8g2gl_turned_scroll_label.cpp implements it

// What design_spec §18 states, held on the targets it is about: every supported
// one has 4-byte pointers.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_turned_label) == 40,
              "a u8g2gl_turned_label is no longer 40 bytes on a 32-bit target (design_spec §18)");

// u8g2gl_turned_label
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_turned_label::u8g2gl_turned_label() = default;

// u8g2gl_turned_label::set_rotation
// The text may now have another length to fit, so it is measured again.
//   degrees — clockwise
void u8g2gl_turned_label::set_rotation(int16_t degrees) {
    const int16_t before = turn_.get_rotation();
    turn_.set_rotation(degrees);
    if (turn_.get_rotation() != before) {
        on_size_changed();
    }
}

int16_t u8g2gl_turned_label::get_rotation() const {
    return turn_.get_rotation();
}

// u8g2gl_turned_label::set_scale
//   scale — 1 or 2
void u8g2gl_turned_label::set_scale(uint8_t scale) {
    const uint8_t before = turn_.get_scale();
    turn_.set_scale(scale);
    if (turn_.get_scale() != before) {
        on_size_changed();
    }
}

uint8_t u8g2gl_turned_label::get_scale() const {
    return turn_.get_scale();
}

// u8g2gl_turned_label::measure
// The base compares the text with its width, so that is the extent along the
// text, in the font's own pixels, while it does.
bool u8g2gl_turned_label::measure(U8G2& display, const char* text) {
    const int16_t width = w_;
    w_ = static_cast<int16_t>(turn_.along(w_, h_) / turn_.get_scale());
    const bool overflow_changed = u8g2gl_label::measure(display, text);
    w_ = width;
    return overflow_changed;
}

// u8g2gl_turned_label::draw_text
//   display — U8G2 display driver instance, the style applied
//   text    — the text to draw, already resolved by render()
//   draw_y  — where level text at its own size would go; unused otherwise
//   style   — the resolved style render() draws with
void u8g2gl_turned_label::draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
    if (turn_.is_plain()) {
        u8g2gl_label::draw_text(display, text, draw_y, style);
        return;
    }

    // --- Step 1: The box as the text sees it ---
    const int scale = turn_.get_scale();
    const int length = drawn_width() * scale;
    const int height = (static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent())) * scale;
    u8g2gl_turn_place place = {x_, y_, turn_.along(w_, h_), turn_.across(w_, h_), 0, 0};

    // --- Step 2: Where the text goes in it ---
    // The level label's rules, in screen pixels: at twice the size there may be
    // an odd one to share out.
    // Where not even "..." fits, its start is what shows.
    const bool cut = long_mode_ == U8G2GL_LONG_DOTS && length > place.along;
    if (style.align == U8G2GL_ALIGN_CENTER && !cut) {
        place.start = u8g2gl_text_centred_offset(place.along, length, u8g2gl_text_left_bearing(display, text) * scale);
    } else if (style.align == U8G2GL_ALIGN_RIGHT && !cut) {
        place.start = place.along - length;
    }
    if (style.valign == U8G2GL_VALIGN_BOTTOM) {
        place.top = place.across - height;
    } else if (style.valign == U8G2GL_VALIGN_CENTER) {
        place.top = (place.across - height) / 2;
    }

    // --- Step 3: The base's drawing, from there ---
    // Told `left`, the base draws from its x, so x is where the text starts.
    u8g2gl_style from_x = style;
    from_x.set_align(U8G2GL_ALIGN_LEFT);
    const int16_t x = x_;
    const int16_t width = w_;
    {
        const u8g2gl_turn_scope scope(display, turn_, place);
        x_ = scope.x();
        w_ = static_cast<int16_t>(place.along / scale);
        u8g2gl_label::draw_text(display, text, scope.y(), from_x);
    }
    x_ = x;
    w_ = width;
}

#endif // U8G2GL_EDITOR
