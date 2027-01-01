/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/gauge/u8g2gl_gauge.cpp
 *
 * Purpose: Implements the gauge: its value, and the three styles it can be drawn
 *          in. Nothing here names a style's function but the dial constant a
 *          design chooses, which is what lets the linker drop the others.
 *
 * Description: A sine table, the ticks, the styles and the class
 *
 * Implements:
 * - SINE:            Sines of 0 to 90 degrees, in 255ths (file scope)
 * - sine():          The sine of any whole angle (file scope)
 * - spoke():         A point at an angle and distance from the centre (file scope)
 * - or_suited():     A size, or the one that suits the dial (file scope)
 * - draw_ticks():    The scale, and how long the needle is to be (file scope)
 * - UNSET:           The dial of a gauge that has been given none (file scope)
 * - u8g2gl_gauge_needle(), u8g2gl_gauge_line(), u8g2gl_gauge_arc()
 * - u8g2gl_gauge: set_dial(), get_dial(), set_range(), get_range()
 * - u8g2gl_gauge: set_value(), get_value(), bind_value(), on_value_changed()
 * - u8g2gl_gauge: tick(), render() [u8g2gl_obj]
 */
#include "widgets/gauge/u8g2gl_gauge.h"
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

// Sines of 0 to 90 degrees, in 255ths: no floating point, and within a pixel of
// it on a dial as wide as any display U8G2 drives.
const uint8_t SINE[91] = {
    0, 4, 9, 13, 18, 22, 27, 31, 35, 40, 44, 49, 53, 57, 62,
    66, 70, 75, 79, 83, 87, 91, 96, 100, 104, 108, 112, 116, 120, 124,
    127, 131, 135, 139, 143, 146, 150, 153, 157, 160, 164, 167, 171, 174, 177,
    180, 183, 186, 190, 192, 195, 198, 201, 204, 206, 209, 211, 214, 216, 219,
    221, 223, 225, 227, 229, 231, 233, 235, 236, 238, 240, 241, 243, 244, 245,
    246, 247, 248, 249, 250, 251, 252, 253, 253, 254, 254, 254, 255, 255, 255,
    255,
};

// sine
// The sine of any whole angle, in 255ths.
//   degrees — clockwise from 3 o'clock, as y grows downwards
int32_t sine(int32_t degrees) {
    degrees %= 360;
    if (degrees < 0) {
        degrees += 360;
    }
    const bool negative = degrees >= 180;
    if (negative) {
        degrees -= 180;
    }
    const int32_t size = SINE[degrees > 90 ? 180 - degrees : degrees];
    return negative ? -size : size;
}

/** A pixel. */
struct point {
    int16_t x;
    int16_t y;
};

// spoke
// The pixel nearest to a place on a spoke of the dial. The distance is in half
// pixels, so that a needle of an odd width can be centred.
//   place   — the dial
//   degrees — the spoke's angle
//   halves  — how far along it, in half pixels
point spoke(const u8g2gl_dial_place& place, int32_t degrees, int32_t halves) {
    const auto away = [halves](int32_t part) -> int16_t {
        const int32_t product = halves * part;
        return static_cast<int16_t>((product + (product < 0 ? -255 : 255)) / 510);
    };
    return {static_cast<int16_t>(place.x + away(sine(degrees + 90))),
            static_cast<int16_t>(place.y + away(sine(degrees)))};
}

// or_suited
// A size the design gives, or the one that suits the dial.
int16_t or_suited(uint8_t size, int32_t suited) {
    return static_cast<int16_t>(size != 0 ? size : suited);
}

// draw_ticks
// The scale, each tick on its own spoke, from the rim inwards.
//   returns — how long the needle is, from the centre: as the design says, or
//             to one pixel short of the longest tick
int16_t draw_ticks(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial) {
    // --- Step 1: The lengths ---
    const int32_t suited = place.radius / 5 + 1;
    const int16_t longer = or_suited(dial.major_length, suited);
    const int16_t shorter = or_suited(dial.tick_length, suited < 5 ? 2 : suited / 2);

    // --- Step 2: One line for each ---
    // Spaced by multiplying before dividing, so an uneven share of the sweep
    // never adds up along the scale.
    int16_t longest = 0;
    const int32_t gaps = dial.ticks > 1 ? dial.ticks - 1 : 1;
    for (int32_t i = 0; i < dial.ticks; i++) {
        const int16_t length = dial.major_every != 0 && i % dial.major_every == 0 ? longer : shorter;
        const int32_t degrees = place.start + (place.sweep * i + gaps / 2) / gaps;
        const point rim = spoke(place, degrees, 2 * place.radius);
        const point inner = spoke(place, degrees, 2 * (length < place.radius ? place.radius - length + 1 : 0));
        u8g2gl_draw_line(display, rim.x, rim.y, inner.x, inner.y);
        longest = length > longest ? length : longest;
    }

    // --- Step 3: The needle's length ---
    const int32_t room = place.radius - longest - (longest > 0 ? 1 : 0);
    return or_suited(dial.needle_length, room > 0 ? room : 0);
}

// The dial of a gauge that has been given none. It has no style, so the gauge
// draws nothing, and links none. Its other values are u8g2gl_dial_of's.
const u8g2gl_dial UNSET = {nullptr, 135, 45, 11, 5, 0, 0, 0, 0, 0, true};

}  // namespace

// u8g2gl_gauge_needle
// The needle is a triangle from the hub to its tip. The line down its middle
// keeps the last few pixels, where the triangle is thinner than one.
void u8g2gl_gauge_needle(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial) {
    const int16_t length = draw_ticks(display, place, dial);
    const int16_t width = or_suited(dial.needle_width, place.radius / 7 + 1);
    const int32_t degrees = place.start + place.turned;
    const point tip = spoke(place, degrees, 2 * length);
    const point left = spoke(place, degrees - 90, width);
    const point right = spoke(place, degrees + 90, width);
    u8g2gl_draw_triangle(display, left.x, left.y, right.x, right.y, tip.x, tip.y);
    u8g2gl_draw_line(display, place.x, place.y, tip.x, tip.y);
    u8g2gl_draw_circle(display, place.x, place.y, static_cast<int16_t>((width + 1) / 2), true, U8G2GL_DRAW_SEGMENT_ALL);
}

// u8g2gl_gauge_line
void u8g2gl_gauge_line(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial) {
    const point tip = spoke(place, place.start + place.turned, 2 * draw_ticks(display, place, dial));
    u8g2gl_draw_line(display, place.x, place.y, tip.x, tip.y);
}

// u8g2gl_gauge_arc
// The track runs along the middle of the arc's thickness, and only where the
// arc is not filled.
void u8g2gl_gauge_arc(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial) {
    int16_t width = or_suited(dial.arc_width, place.radius / 5 + 1);
    if (width > place.radius) {
        width = place.radius;
    }
    const int16_t reached = static_cast<int16_t>(place.start + place.turned);
    if (dial.track) {
        u8g2gl_draw_arc(display, place.x, place.y, static_cast<int16_t>(place.radius - width / 2), reached,
                        static_cast<int16_t>(place.start + place.sweep));
    }
    u8g2gl_draw_arc(display, place.x, place.y, place.radius, place.start, reached, width);
}

// u8g2gl_gauge
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_gauge::u8g2gl_gauge() : dial_(&UNSET), range_(&u8g2gl_range_of<0, 100>::value) {}

// u8g2gl_gauge::set_dial
// Always marks the frame dirty: the designer changes a dial in place.
//   dial — the constant to use
void u8g2gl_gauge::set_dial(const u8g2gl_dial& dial) {
    dial_ = &dial;
    mark_dirty();
}

const u8g2gl_dial& u8g2gl_gauge::get_dial() const {
    return *dial_;
}

// u8g2gl_gauge::set_range
// Always marks the frame dirty, as set_dial() does.
//   range — the constant to use
void u8g2gl_gauge::set_range(const u8g2gl_range& range) {
    range_ = &range;
    mark_dirty();
}

const u8g2gl_range& u8g2gl_gauge::get_range() const {
    return *range_;
}

// u8g2gl_gauge::set_value
// Keeps the value as given, so the range may be set before it or after.
//   value — the new value
void u8g2gl_gauge::set_value(int32_t value) {
    if (value_ != value) {
        value_ = value;
        mark_dirty();
    }
}

int32_t u8g2gl_gauge::get_value() const {
    return value_;
}

// u8g2gl_gauge::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this gauge
bool u8g2gl_gauge::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_gauge::on_value_changed);
}

// u8g2gl_gauge::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_gauge::on_value_changed(void* binding) {
    auto* gauge = static_cast<u8g2gl_gauge*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (gauge == nullptr || subject == nullptr) {
        return;
    }
    gauge->set_value(subject->get());
}

// u8g2gl_gauge::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_gauge::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_gauge::render
//   display — U8G2 display driver instance
void u8g2gl_gauge::render(U8G2& display) {
    // --- Step 1: The background and the colour ---
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));

    // --- Step 2: The largest circle that fits, which is an odd number of pixels wide ---
    const int16_t smaller = w_ < h_ ? w_ : h_;
    u8g2gl_dial_place place;
    place.radius = static_cast<int16_t>((smaller - 2 * style.padding - 1) / 2);
    if (dial_->draw == nullptr || place.radius < 1) {
        return;
    }
    place.x = static_cast<int16_t>(x_ + (w_ - 1) / 2);
    place.y = static_cast<int16_t>(y_ + (h_ - 1) / 2);

    // --- Step 3: The sweep, clockwise, and how much of it the value takes ---
    // Two angles a whole turn apart are a full circle; two that are equal are
    // no sweep at all, as for an arc.
    int32_t sweep = static_cast<int32_t>(dial_->end_angle) - dial_->start_angle;
    if (sweep < 0 || sweep > 360) {
        sweep = (sweep % 360 + 360) % 360;
    }
    place.start = dial_->start_angle;
    place.sweep = static_cast<int16_t>(sweep);
    place.turned = static_cast<int16_t>(u8g2gl_range_share(*range_, value_, place.sweep));
    dial_->draw(display, place, *dial_);
}
