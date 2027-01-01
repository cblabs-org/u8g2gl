/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/glyph/u8g2gl_turned_glyph.cpp
 *
 * Purpose: Implementation of u8g2gl_turned_glyph.
 *
 * Description: Places the glyph as u8g2gl_glyph does, in the box as the glyph
 *              sees it, and draws it inside a u8g2gl_turn_scope.
 *
 * Implements:
 * - u8g2gl_turned_glyph: a glyph, turned or enlarged
 *     - set_rotation(), get_rotation(), set_scale(), get_scale()
 *     - render() [u8g2gl_obj]
 */
#include "widgets/glyph/u8g2gl_turned_glyph.h"

// What design_spec §18 states, held on the targets it is about: every supported
// one has 4-byte pointers.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_turned_glyph) == sizeof(u8g2gl_glyph),
              "a u8g2gl_turned_glyph is larger than a u8g2gl_glyph on a 32-bit target (design_spec §18)");

// u8g2gl_turned_glyph
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_turned_glyph::u8g2gl_turned_glyph() = default;

// u8g2gl_turned_glyph::set_rotation
//   degrees — clockwise
void u8g2gl_turned_glyph::set_rotation(int16_t degrees) {
    turn_.set_rotation(degrees);
    mark_dirty();
}

int16_t u8g2gl_turned_glyph::get_rotation() const {
    return turn_.get_rotation();
}

// u8g2gl_turned_glyph::set_scale
//   scale — 1 or 2
void u8g2gl_turned_glyph::set_scale(uint8_t scale) {
    turn_.set_scale(scale);
    mark_dirty();
}

uint8_t u8g2gl_turned_glyph::get_scale() const {
    return turn_.get_scale();
}

// u8g2gl_turned_glyph::render
//   display — U8G2 display driver instance
void u8g2gl_turned_glyph::render(U8G2& display) {
    // --- Step 1: The font, the colours and the glyph ---
    const u8g2gl_style style = get_resolved_style();
    const uint16_t codepoint = prepare(display, style);
    if (codepoint == 0) {
        return;
    }

    // --- Step 2: Its place in the box as it sees it ---
    const int16_t along = turn_.along(w_, h_);
    const int16_t across = turn_.across(w_, h_);
    const place at = placed(display, style, codepoint, along, across, turn_.get_scale());
    const u8g2gl_turn_place in_box = {x_, y_, along, across, at.x, at.y};

    // --- Step 3: Draw it, turned ---
    const u8g2gl_turn_scope scope(display, turn_, in_box);
    display.drawGlyph(u8g2gl_coord_pos(scope.x()), u8g2gl_coord_pos(scope.y()), codepoint);
}
