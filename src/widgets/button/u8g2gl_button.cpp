/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/button/u8g2gl_button.cpp
 *
 * Purpose: Implements the interactive push button widget. Supports zero-copy
 *          string pointer management ([D-1]), configurable border frame width,
 *          focus state visual inversion (§12.2) when not disabled, and centered
 *          UTF-8 label text rendering, measured as u8g2gl_label measures
 *          (u8g2gl_text_drawn_width(), runtime 0.26.0). Operates statically
 *          with U8G2GL_IDLE lifecycle to maximize microcontroller sleep
 *          opportunities ([D-15]).
 *
 *          Its label is the bound subject's text when bind_text() (inherited)
 *          is active, otherwise the literal — the same rule u8g2gl_label
 *          follows; before PR-04 WO10b render() read only the literal, so a
 *          bound button drew no label.
 *
 * Description: Implementation of set_text, get_text, set_border_width,
 *              get_border_width, draws_own_outline, tick, and render methods
 *              for u8g2gl_button.
 *
 * Implements:
 * - u8g2gl_button: set_text(), get_text(), set_border_width(), get_border_width()
 * - u8g2gl_button: draws_own_outline(), tick(), render() [u8g2gl_obj]
 */
#include "widgets/button/u8g2gl_button.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_private.h"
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

// u8g2gl_button
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_button::u8g2gl_button() = default;

// u8g2gl_button::set_text
// Stores pointer to the button label text and flags the object as dirty.
// Zero-copy: does not copy bytes or allocate memory.
//   text — null-terminated UTF-8 string, or nullptr to clear
void u8g2gl_button::set_text(const char* text) {
    text_ = text;
    mark_dirty();
}

// u8g2gl_button::get_text
// Accessor for the active button label text pointer.
// Returns nullptr if no text has been configured.
const char* u8g2gl_button::get_text() const {
    return text_;
}

// u8g2gl_button::set_border_width
// Configures border stroke thickness in pixels and marks object dirty.
//   w — border width in pixels (0 disables border)
void u8g2gl_button::set_border_width(uint8_t w) {
    if (border_width_ != w) {
        border_width_ = w;
        mark_dirty();
    }
}

// u8g2gl_button::get_border_width
// Accessor for active border thickness in pixels.
// Returns border width in pixels.
uint8_t u8g2gl_button::get_border_width() const {
    return border_width_;
}

// u8g2gl_button::draws_own_outline
// True whenever the border draws at all: its outermost layer is the box's own
// one-pixel frame, the same pixels the framework's style outline would draw a
// second time, and under xor the two would cancel.
bool u8g2gl_button::draws_own_outline() const {
    return border_width_ > 0;
}

// u8g2gl_button::tick
// Static widget lifecycle: returns U8G2GL_IDLE as buttons do not animate.
// Returning U8G2GL_IDLE allows framework sleep-hinting to put the MCU
// into low-power sleep rather than busy-polling ([D-15]).
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_button::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

// u8g2gl_button::render
// Draws the button frame, optional focus inversion, and centered label text.
//   display — U8G2 display driver instance
void u8g2gl_button::render(U8G2& display) {
    // --- Step 1: Early exit on degenerate geometry ---
    if (w_ <= 0 || h_ <= 0) {
        return;
    }

    // --- Step 2: Apply resolved font styling ---
    // U8G2 state is scoped and saved by the framework's u8g2gl_state_saver (§11.3).
    const u8g2gl_style style = get_resolved_style();
    if (style.font != nullptr) {
        display.setFont(style.font);
    }

    // --- Step 3: Check focus inversion state (§12.2) ---
    // draws_inverted() states the rule for every built-in: inverted when the
    // style sets `invert`, or when focused with no focus style; a focus style
    // without `invert` is the focused look on its own. Never while disabled:
    // the ring skips a disabled button, and one disabled while focused must
    // not keep the highlight.
    const bool is_focused = draws_inverted(style);

    // --- Step 4: Draw background inversion if focused ---
    // u8g2gl_draw_styled_box() draws rounded corners when the style has a
    // radius, and owns the coordinate conversion.
    if (is_focused) {
        display.setDrawColor(static_cast<uint8_t>(style.draw_color));
        u8g2gl_draw_styled_box(display, x_, y_, w_, h_, true, style, style.get_radius());
    }

    // --- Step 5: Draw border frame(s) ---
    // For border_width == 1, draw a single rounded frame matching style radius.
    // For border_width > 1, draw concentric nested frames inset by 1px per layer.
    // Each layer goes through u8g2gl_draw_styled_box(), which clamps the
    // radius per layer.
    // Layer 0 lies on exactly the pixels of a style's `border` outline, which
    // is why draws_own_outline() tells the framework to leave that outline out.
    if (border_width_ > 0) {
        display.setDrawColor(static_cast<uint8_t>(style.draw_color));
        if (border_width_ == 1) {
            u8g2gl_draw_styled_box(display, x_, y_, w_, h_, false, style, style.get_radius());
        } else {
            for (uint8_t i = 0; i < border_width_; ++i) {
                int16_t bx = static_cast<int16_t>(x_ + i);
                int16_t by = static_cast<int16_t>(y_ + i);
                int16_t bw = static_cast<int16_t>(w_ - 2 * i);
                int16_t bh = static_cast<int16_t>(h_ - 2 * i);
                if (bw <= 0 || bh <= 0) {
                    break;
                }
                int16_t br = (style.get_radius() > i) ? static_cast<int16_t>(style.get_radius() - i) : 0;
                u8g2gl_draw_styled_box(display, bx, by, bw, bh, false, style, br);
            }
        }
    }

    // --- Step 6: Render label text ---
    // A binding wins over the literal whichever was set first, and is read now,
    // at render time, into a stack buffer (none per button). Nothing is cached
    // from the text, so the inherited on_text_binding_changed() — mark dirty —
    // is all a change needs.
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* bound = bound_text(buffer, sizeof(buffer));
    const char* text = bound != nullptr ? bound : text_;
    if (text == nullptr || text[0] == '\0') {
        return;
    }

    // On focused buttons, draw text with color 0 to contrast against the solid background.
    if (is_focused) {
        display.setDrawColor(0);
    } else {
        display.setDrawColor(static_cast<uint8_t>(style.draw_color));
    }
    display.setFontMode(static_cast<uint8_t>(style.font_mode));

    // Vertical centering within button bounds
    int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    int y_offset = (h_ > 0) ? (h_ - font_height) / 2 : 0;
    int16_t draw_y = static_cast<int16_t>(y_ + y_offset);

    // Horizontal placement, measured as the label measures (design_spec §6.3):
    // centred by default, the lit span centred in the whole box; right-aligned,
    // the drawn width ends on the last column inside border and padding; left,
    // from the first column inside them. Not getUTF8Width(), which counts the
    // first glyph's left bearing twice, so right-aligned text ended short.
    const int text_width = u8g2gl_text_drawn_width(display, text);
    int16_t draw_x = static_cast<int16_t>(
        x_ + u8g2gl_text_centred_offset(w_, text_width, u8g2gl_text_left_bearing(display, text)));

    if (style.has(U8G2GL_STYLE_ALIGN)) {
        if (style.align == U8G2GL_ALIGN_LEFT) {
            draw_x = static_cast<int16_t>(x_ + border_width_ + style.padding);
        } else if (style.align == U8G2GL_ALIGN_RIGHT) {
            draw_x = static_cast<int16_t>(x_ + w_ - border_width_ - style.padding - text_width);
        }
    }

    // Origins wrap explicitly and U8G2 clips them — see u8g2gl_coord_pos().
    display.drawUTF8(u8g2gl_coord_pos(draw_x), u8g2gl_coord_pos(draw_y), text);
}
