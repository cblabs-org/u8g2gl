/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/slider/u8g2gl_slider.cpp
 *
 * Purpose: Implements the slider's drawing. Its value and steps are
 *          u8g2gl_range_control's.
 *
 * Description: The orientation, the thumb's place, and the track in two parts
 *
 * Implements:
 * - thumb_place(): Where along the track the thumb starts (file scope)
 * - u8g2gl_slider: set_orientation(), get_orientation()
 * - u8g2gl_slider: render() [u8g2gl_obj]
 */
#include "widgets/slider/u8g2gl_slider.h"
#include "draw/u8g2gl_draw.h"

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

// thumb_place
// Where the thumb starts, from the low end, rounded to the nearest pixel.
// Halves both distances until the span fits 16 bits, so the product fits 32
// and no 64-bit division is linked. A halved span is still finer than the
// pixels it is divided into.
//   range  — the slider's range
//   value  — a value inside it
//   travel — how many pixels the thumb can move, at least 0
int16_t thumb_place(const u8g2gl_range& range, int32_t value, int16_t travel) {
    uint32_t span = static_cast<uint32_t>(range.max_value) - static_cast<uint32_t>(range.min_value);
    uint32_t offset = static_cast<uint32_t>(value) - static_cast<uint32_t>(range.min_value);
    if (range.max_value <= range.min_value) {
        return 0;
    }
    while (span > 0xFFFFu) {
        span >>= 1;
        offset >>= 1;
    }
    return static_cast<int16_t>((offset * static_cast<uint32_t>(travel) + span / 2) / span);
}

}  // namespace

// u8g2gl_slider
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_slider::u8g2gl_slider() = default;

// u8g2gl_slider::set_orientation
//   orientation — across or upright
void u8g2gl_slider::set_orientation(u8g2gl_orientation_t orientation) {
    if (orientation_ != orientation) {
        orientation_ = orientation;
        mark_dirty();
    }
}

u8g2gl_orientation_t u8g2gl_slider::get_orientation() const {
    return orientation_;
}

// u8g2gl_slider::render
//   display — U8G2 display driver instance
void u8g2gl_slider::render(U8G2& display) {
    // --- Step 1: The space it has, along the track and across it ---
    const u8g2gl_style style = get_resolved_style();
    const bool upright = orientation_ == U8G2GL_ORIENTATION_VERTICAL;
    const int16_t length = static_cast<int16_t>((upright ? h_ : w_) - 2 * style.padding);
    const int16_t depth = static_cast<int16_t>((upright ? w_ : h_) - 2 * style.padding);
    display.setDrawColor(begin_inverted_box(display, style));
    if (length <= 0 || depth <= 0) {
        return;
    }

    // --- Step 2: The thumb: a little over half as long as it is deep ---
    int16_t thumb = static_cast<int16_t>(depth / 2 + 1);
    if (thumb < 3) {
        thumb = 3;  // the smallest that can be hollow
    }
    if (thumb > length) {
        thumb = length;
    }
    const int16_t place = thumb_place(get_range(), get_value(), static_cast<int16_t>(length - thumb));

    // --- Step 3: How thick the two parts of the track are ---
    // Both are centred on the depth exactly, so both are odd when it is odd.
    const int16_t thin = static_cast<int16_t>(depth % 2 == 0 ? 2 : 1);
    int16_t thick = static_cast<int16_t>(depth / 4 * 2 + depth % 2);
    if (thick < thin + 2) {
        thick = static_cast<int16_t>(thin + 2 < depth ? thin + 2 : depth);
    }

    // --- Step 4: Draw them, no pixel twice, so an xor draw colour is right too ---
    // One part of the slider: where it starts from the low end, how long it is
    // and how thick, turned to the way the slider runs.
    const auto part = [&](int16_t start, int16_t long_by, int16_t thick_by, bool filled) {
        if (long_by <= 0) {
            return;
        }
        const int16_t along = static_cast<int16_t>(style.padding + (upright ? length - start - long_by : start));
        const int16_t across = static_cast<int16_t>(style.padding + (depth - thick_by) / 2);
        u8g2gl_draw_square_box(display, static_cast<int16_t>(x_ + (upright ? across : along)),
                               static_cast<int16_t>(y_ + (upright ? along : across)), upright ? thick_by : long_by,
                               upright ? long_by : thick_by, filled);
    };
    part(0, place, thick, true);
    // While the colours are swapped, a filled thumb at an end would run into the
    // background and look like a shorter slider. One pixel in on every side
    // keeps an edge around it, unless that leaves too little to be hollow.
    const int16_t inset = draws_inverted(style) && thumb >= 5 && depth >= 5 ? 1 : 0;
    part(static_cast<int16_t>(place + inset), static_cast<int16_t>(thumb - 2 * inset),
         static_cast<int16_t>(depth - 2 * inset), is_adjusting());
    part(static_cast<int16_t>(place + thumb), static_cast<int16_t>(length - place - thumb), thin, true);
}
