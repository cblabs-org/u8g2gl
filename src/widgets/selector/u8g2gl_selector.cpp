/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/selector/u8g2gl_selector.cpp
 *
 * Purpose: Implements the selector's drawing. Its options, value and steps are
 *          u8g2gl_choice's; its arrows are the number stepper's.
 *
 * Description: One option in the middle, and an arrow at each side
 *
 * Implements:
 * - u8g2gl_selector: render() [u8g2gl_obj]
 */
#include "widgets/selector/u8g2gl_selector.h"
#include "core/u8g2gl_coord.h"
#include "draw/u8g2gl_draw_arrows.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// u8g2gl_selector
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_selector::u8g2gl_selector() = default;

// u8g2gl_selector::render
//   display — U8G2 display driver instance
void u8g2gl_selector::render(U8G2& display) {
    if (w_ <= 0 || h_ <= 0) {
        return;
    }

    // --- Step 1: Apply the resolved style and the inverted look (§12.2) ---
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // --- Step 2: The option, in the middle ---
    const uint16_t options = count();
    if (options == 0) {
        return;
    }
    const uint16_t at = shown();
    char buffer[U8G2GL_OPTION_TEXT_SIZE];
    const char* text = option_text(at, buffer);
    const int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    const int16_t text_y = static_cast<int16_t>(y_ + (h_ - font_height) / 2);
    const int16_t text_w = static_cast<int16_t>(display.getUTF8Width(text));
    display.drawUTF8(u8g2gl_coord_pos(x_ + (w_ - text_w) / 2), u8g2gl_coord_pos(text_y), text);

    // --- Step 3: The arrows, while it has focus ---
    if (!is_focused() || is_disabled()) {
        return;
    }
    const bool round = get_cycle() && options > 1;
    u8g2gl_draw_adjust_arrows(display, static_cast<int16_t>(x_ + style.padding),
                              static_cast<int16_t>(x_ + w_ - 1 - style.padding), text_y, round || at > 0,
                              round || at + 1 < options, is_adjusting());
}
