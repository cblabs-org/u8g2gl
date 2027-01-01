/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/page_dots/u8g2gl_page_dots.cpp
 *
 * Purpose: Implements the row of page dots, and the drawing the icon menu
 *          shares.
 *
 * Description: The dots are drawn in rows and not with U8G2's circles, which
 *              at these sizes are no rounder and take more flash.
 *
 * Implements:
 * File scope:
 * - kSmallest, kClosest: The least a dot and its step may be
 * - kNoPage: What a value too big to keep becomes
 * - draw_dot(): One dot, by rows
 *
 * - u8g2gl_draw_page_dots()
 * - u8g2gl_page_dots: set_count(), set_value(), bind_value()
 * - u8g2gl_page_dots: on_value_changed(), the binding's observer callback
 * - u8g2gl_page_dots: tick(), render() [u8g2gl_obj]
 */
#include "widgets/page_dots/u8g2gl_page_dots.h"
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

// The smallest dot whose filled look differs from its empty one, and the least
// from one such dot to the next.
constexpr int16_t kSmallest = 3;
constexpr int16_t kClosest = 4;

// What is kept for a value that does not fit in the object: no page.
constexpr int16_t kNoPage = -1;

// draw_dot
// A square with its corners cut. An empty dot is a ring at 7 pixels and more,
// and a smaller square below that, where a ring would have no hole to see.
//   display — U8G2 display driver instance, its draw colour set
//   x, y    — the top left of its cell
//   size    — the cell's width and height, odd
//   filled  — whether it is the current one
void draw_dot(U8G2& display, int16_t x, int16_t y, int16_t size, bool filled) {
    const int16_t across = filled || size > 5 ? size : static_cast<int16_t>(size > 3 ? 3 : 1);
    const int16_t margin = static_cast<int16_t>((size - across) / 2);
    const int16_t cut = across > 5 ? 2 : (across > 3 ? 1 : 0);
    for (int16_t row = 0; row < across; ++row) {
        const int16_t edge = row < across - 1 - row ? row : static_cast<int16_t>(across - 1 - row);
        const int16_t inset = edge < cut ? static_cast<int16_t>(cut - edge) : 0;
        const int16_t left = static_cast<int16_t>(x + margin + inset);
        const int16_t length = static_cast<int16_t>(across - 2 * inset);
        const int16_t at = static_cast<int16_t>(y + margin + row);
        if (filled || across <= 5 || edge == 0) {
            u8g2gl_draw_hline(display, left, at, length);
        } else {
            u8g2gl_draw_hline(display, left, at, 1);
            u8g2gl_draw_hline(display, static_cast<int16_t>(left + length - 1), at, 1);
        }
    }
}

}  // namespace

// u8g2gl_draw_page_dots
//   display — U8G2 display driver instance, its draw colour set
//   box     — where they go
//   count   — how many
//   value   — which is filled, from 0
void u8g2gl_draw_page_dots(U8G2& display, const u8g2gl_rect& box, uint16_t count, int32_t value) {
    if (count == 0 || box.h < kSmallest || box.w < kSmallest) {
        return;
    }

    // --- Step 1: The largest odd size that fits, then the closest together ---
    const int32_t gaps = count - 1;
    int16_t size = static_cast<int16_t>((box.h - 1) | 1);
    int16_t pitch = static_cast<int16_t>(size + size / 2 + 2);
    while (size > kSmallest && gaps * pitch + size > box.w) {
        size = static_cast<int16_t>(size - 2);
        pitch = static_cast<int16_t>(size + size / 2 + 2);
    }
    while (pitch > kClosest && gaps * pitch + size > box.w) {
        --pitch;
    }

    // --- Step 2: Still too many: those around the current one ---
    int32_t first = 0;
    int32_t shown = count;
    const int32_t room = (box.w - size) / pitch + 1;
    if (shown > room) {
        shown = room;
        first = value - room / 2;
        if (first > count - room) {
            first = count - room;
        }
        if (first < 0) {
            first = 0;
        }
    }

    // --- Step 3: Draw them, in the middle of the box ---
    int16_t x = static_cast<int16_t>(box.x + (box.w - ((shown - 1) * pitch + size)) / 2);
    const int16_t y = static_cast<int16_t>(box.y + (box.h - size) / 2);
    for (int32_t i = first; i < first + shown; ++i) {
        draw_dot(display, x, y, size, i == value);
        x = static_cast<int16_t>(x + pitch);
    }
}

// u8g2gl_page_dots
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_page_dots::u8g2gl_page_dots() = default;

// u8g2gl_page_dots::set_count
//   count — how many pages
void u8g2gl_page_dots::set_count(uint16_t count) {
    if (count_ != count) {
        count_ = count;
        mark_dirty();
    }
}

// u8g2gl_page_dots::set_value
//   value — the current page's position
void u8g2gl_page_dots::set_value(int32_t value) {
    const int16_t kept = value == static_cast<int16_t>(value) ? static_cast<int16_t>(value) : kNoPage;
    if (value_ != kept) {
        value_ = kept;
        mark_dirty();
    }
}

// u8g2gl_page_dots::bind_value
//   subject — int subject to observe; must outlive this object
bool u8g2gl_page_dots::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_page_dots::on_value_changed);
}

// u8g2gl_page_dots::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_page_dots::on_value_changed(void* binding) {
    auto* dots = static_cast<u8g2gl_page_dots*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (dots != nullptr && subject != nullptr) {
        dots->set_value(subject->get());
    }
}

// u8g2gl_page_dots::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_page_dots::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_page_dots::render
//   display — U8G2 display driver instance
void u8g2gl_page_dots::render(U8G2& display) {
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    const int16_t padding = style.padding;
    u8g2gl_draw_page_dots(display,
                          {static_cast<int16_t>(x_ + padding), static_cast<int16_t>(y_ + padding),
                           static_cast<int16_t>(w_ - 2 * padding), static_cast<int16_t>(h_ - 2 * padding)},
                          count_, value_);
}
