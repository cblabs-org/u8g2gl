/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/list/u8g2gl_list.cpp
 *
 * Purpose: Implements the list's drawing. Its options, value and steps are
 *          u8g2gl_choice's.
 *
 * Description: Which rows are in view, the rows, and the scroll bar
 *
 * Implements:
 * - kBarWidth, kBarGap, kMinThumb: The scroll bar's sizes (file scope)
 * - draw_scroll_bar(): The line, and the thumb on it (file scope)
 * - u8g2gl_list: render() [u8g2gl_obj]
 */
#include "widgets/list/u8g2gl_list.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"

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

// The scroll bar: a thumb this wide on a line one pixel wide, this far from
// the rows, and never shorter than this.
constexpr int16_t kBarWidth = 3;
constexpr int16_t kBarGap = 1;
constexpr int16_t kMinThumb = 3;

// draw_scroll_bar
// A line with a thumb on it, as long a part of the line as the rows in view are
// of all of them. The line stops at the thumb, so that no pixel is drawn twice
// under an xor draw colour.
//   display — U8G2 display driver instance, the draw colour set
//   x, y    — its top-left corner
//   length  — its height
//   top     — the first row in view
//   visible — how many are in view
//   rows    — how many there are, more than `visible`
void draw_scroll_bar(U8G2& display, int16_t x, int16_t y, int16_t length, int32_t top, int32_t visible, int32_t rows) {
    const int32_t share = length * visible / rows;
    const int16_t thumb = static_cast<int16_t>(share < kMinThumb ? kMinThumb : share);
    if (thumb > length) {
        return;
    }
    const int16_t above = static_cast<int16_t>((length - thumb) * top / (rows - visible));
    const int16_t below = static_cast<int16_t>(length - thumb - above);
    if (above > 0) {
        display.drawVLine(u8g2gl_coord_pos(x + kBarWidth / 2), u8g2gl_coord_pos(y), static_cast<u8g2_uint_t>(above));
    }
    display.drawBox(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y + above), static_cast<u8g2_uint_t>(kBarWidth),
                    static_cast<u8g2_uint_t>(thumb));
    if (below > 0) {
        display.drawVLine(u8g2gl_coord_pos(x + kBarWidth / 2), u8g2gl_coord_pos(y + above + thumb),
                          static_cast<u8g2_uint_t>(below));
    }
}

}  // namespace

// u8g2gl_list
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_list::u8g2gl_list() = default;

// u8g2gl_list::render
//   display — U8G2 display driver instance
void u8g2gl_list::render(U8G2& display) {
    const u8g2gl_style style = get_resolved_style();
    const int16_t inner_h = static_cast<int16_t>(h_ - 2 * style.padding);
    int16_t inner_w = static_cast<int16_t>(w_ - 2 * style.padding);
    if (inner_w <= 0 || inner_h <= 0) {
        return;
    }

    // --- Step 1: Apply the resolved style and the inverted look (§12.2) ---
    // While its rows are being moved through, focus shows as the filled row and
    // not by inverting the whole list, unless its style asks for that.
    const bool adjusting = is_adjusting() && !is_disabled();
    const uint8_t color = adjusting && !style.invert ? static_cast<uint8_t>(style.draw_color)
                                                     : begin_inverted_box(display, style);
    display.setDrawColor(color);
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // --- Step 2: Which rows are in view: move only as far as the current one needs ---
    const int32_t rows = count();
    if (rows == 0) {
        return;
    }
    const int16_t row_h =
        static_cast<int16_t>(static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent()) + 2);
    const int32_t visible = inner_h > row_h ? inner_h / row_h : 1;
    const int32_t current = shown();
    int32_t top = top_;
    if (top + visible > rows) {
        top = rows > visible ? rows - visible : 0;
    }
    if (current < top) {
        top = current;
    } else if (current >= top + visible) {
        top = current - visible + 1;
    }
    top_ = static_cast<uint16_t>(top);

    // --- Step 3: The scroll bar, when there are more rows than fit ---
    const int16_t left = static_cast<int16_t>(x_ + style.padding);
    const int16_t upper = static_cast<int16_t>(y_ + style.padding);
    if (rows > visible && inner_w > kBarWidth + kBarGap) {
        inner_w = static_cast<int16_t>(inner_w - kBarWidth - kBarGap);
        draw_scroll_bar(display, static_cast<int16_t>(left + inner_w + kBarGap), upper, inner_h, top, visible, rows);
    }

    // --- Step 4: The rows, cut off where the list or its bar begins ---
    u8g2gl_nested_clip clip(display, {left, upper, inner_w, inner_h});
    if (!clip.drawable()) {
        return;
    }
    for (int32_t row = top; row < rows && row < top + visible; ++row) {
        const int16_t row_y = static_cast<int16_t>(upper + (row - top) * row_h);
        if (row == current) {
            const u8g2_uint_t width = static_cast<u8g2_uint_t>(inner_w);
            const u8g2_uint_t height = static_cast<u8g2_uint_t>(row_h);
            if (adjusting) {
                display.drawBox(u8g2gl_coord_pos(left), u8g2gl_coord_pos(row_y), width, height);
                display.setDrawColor(color != 0 ? 0 : 1);
            } else {
                display.drawFrame(u8g2gl_coord_pos(left), u8g2gl_coord_pos(row_y), width, height);
            }
        }
        char buffer[U8G2GL_OPTION_TEXT_SIZE];
        display.drawUTF8(u8g2gl_coord_pos(left + 2), u8g2gl_coord_pos(row_y + 1),
                         option_text(static_cast<uint16_t>(row), buffer));
        display.setDrawColor(color);
    }
}
