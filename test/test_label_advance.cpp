/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_advance.cpp
 *
 * Purpose: Proves in real U8G2 pixels that a label measures text as it draws
 *          it: from the text's origin to its last lit column. Not by
 *          getUTF8Width(), which counts a first glyph's left bearing twice,
 *          and not by the advance sum drawUTF8() returns, which counts the
 *          last glyph's trailing space. In a font whose "1" has a left
 *          bearing, "1 min" in a 16 px column shortens to "1..." (not to
 *          "..." alone), which fits; right-aligned text ends on its box's last
 *          column; centred text is centred by its drawn width.
 *
 * Description: u8g2_font_luRS08_tr from extern/u8g2: its "1" has a 2 px left
 *              bearing, getUTF8Width("1...") says 17, and its glyphs have
 *              trailing space. Each case renders the label through
 *              u8g2gl_render_object() and compares the frame with a reference
 *              U8G2 draws by hand at the expected x, the widths found from
 *              pixels, so the reference is independent of the label.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "label_modes.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// A font whose first glyph here has a left bearing, as underground_10's has.
const uint8_t* const kFont = u8g2_font_luRS08_tr;

// The column: as wide as "1..." is drawn in kFont.
constexpr int16_t kX = 20;
constexpr int16_t kY = 10;
constexpr int16_t kColumnW = 16;
constexpr int16_t kH = 16;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind
// it, set up as test_label_dots.cpp sets it up.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // u8g2_m_16_8_f() returns one static buffer, so each frame is copied out.
    frame_t snapshot() {
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// lit_outside
// Lit pixels of a snapshot left of `x0` or at or right of `x1`.
int lit_outside(const frame_t& f, int x0, int x1) {
    int n = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool lit = ((f[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
            n += (lit && (x < x0 || x >= x1)) ? 1 : 0;
        }
    }
    return n;
}

// lit_count
// Every lit pixel: a guard against comparing two blanks.
int lit_count(const frame_t& f) {
    return lit_outside(f, 0, 0);
}

// last_lit_column
// The rightmost column of a snapshot with a lit pixel, or -1.
int last_lit_column(const frame_t& f) {
    int last = -1;
    for (int x = 0; x < kDisplayWidth; ++x) {
        for (int page = 0; page < kDisplayHeight / 8; ++page) {
            if (f[page * kDisplayWidth + x] != 0) {
                last = x;
            }
        }
    }
    return last;
}

// drawn_width
// A text's drawn width in kFont: its last lit column plus one, drawn
// unclipped from x = 0 into a cleared buffer, which is cleared again after.
int drawn_width(real_display& real, const char* text) {
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(kFont);
    display.setFontPosTop();
    display.setMaxClipWindow();
    display.drawUTF8(0, 0, text);
    const int width = last_lit_column(real.snapshot()) + 1;
    display.clearBuffer();
    return width;
}

// first_lit_column
// The leftmost column of a snapshot with a lit pixel, or -1.
int first_lit_column(const frame_t& f) {
    for (int x = 0; x < kDisplayWidth; ++x) {
        for (int page = 0; page < kDisplayHeight / 8; ++page) {
            if (f[page * kDisplayWidth + x] != 0) {
                return x;
            }
        }
    }
    return -1;
}

// ink_start
// Where a text's ink starts in kFont, from its origin: its first lit column,
// the text drawn unclipped from x = 8 into a cleared buffer, less 8.
int ink_start(real_display& real, const char* text) {
    constexpr int kOrigin = 8;
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(kFont);
    display.setFontPosTop();
    display.setMaxClipWindow();
    display.drawUTF8(kOrigin, 0, text);
    const int first = first_lit_column(real.snapshot());
    display.clearBuffer();
    return first - kOrigin;
}

// advance_sum
// What drawUTF8() returns: every glyph's advance, the last's trailing space
// included. Drawn into an empty clip window, so nothing reaches the buffer.
int advance_sum(U8G2& display, const char* text) {
    display.setFont(kFont);
    display.setClipWindow(0, 0, 0, 0);
    const int width = static_cast<int>(display.drawUTF8(0, 0, text));
    display.setMaxClipWindow();
    return width;
}

// box_top
// The row valign center (the default) puts the glyph box's top at, under the
// reference height the framework establishes: every glyph of the font.
int box_top(U8G2& display, int16_t y, int16_t h) {
    display.setFont(kFont);
    display.setFontRefHeightAll();
    const int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    return y + (h - font_height) / 2;
}

// render_label
// One frame holding only the label, drawn as the framework draws it.
frame_t render_label(real_display& real, u8g2gl_label& label) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&label};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// render_reference
// `text` drawn by hand at (x, top) under the framework's font state, clipped
// to `box` when one is given, else not clipped at all.
frame_t render_reference(real_display& real, const char* text, int x, int top, const u8g2gl_rect* box) {
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(kFont);
    display.setFontPosTop();
    display.setFontRefHeightAll();
    display.setDrawColor(1);
    display.setFontMode(0);
    if (box != nullptr) {
        u8g2gl_apply_clip(display, *box);
    }
    // U8G2's top position puts the glyph box's first row one below its y.
    display.drawUTF8(static_cast<u8g2_uint_t>(x), static_cast<u8g2_uint_t>(top - 1), text);
    display.setMaxClipWindow();
    return real.snapshot();
}

// a_label
// A label of `text` in kFont at (kX, kY), `w` wide, aligned `align`.
template <typename T>
void a_label(styled<T>& label, const char* text, int16_t w, u8g2gl_align_t align, u8g2gl_long_mode_t mode) {
    label.set_coords(kX, kY, w, kH);
    label.set_font(kFont);
    label.set_align(align);
    label.set_long_mode(mode);
    label.set_text(text);
}

}  // namespace

// The font is the case this is about: "1" has a left bearing, so
// getUTF8Width() says "1..." is wider than the column it is drawn in, and its
// glyphs have trailing space, so the advance sum is wider than what is drawn.
// The label's measure is the drawn width, found here from pixels.
TEST(LabelAdvancePixels, TheFontHasTheBearingsTheCaseNeeds) {
    real_display real;
    U8G2& display = real.display();
    display.setFont(kFont);
    EXPECT_GT(u8g2_GetXOffsetGlyph(display.getU8g2(), '1'), 0) << "'1' must have a left bearing";
    EXPECT_LE(drawn_width(real, "1..."), kColumnW);
    display.setFont(kFont);
    EXPECT_GT(static_cast<int>(display.getUTF8Width("1...")), kColumnW);
    EXPECT_GT(advance_sum(display, "1 min"), drawn_width(real, "1 min")) << "the last glyph must have trailing space";
    EXPECT_GT(drawn_width(real, "1 min"), kColumnW) << "the text must overflow";
    for (const char* text : {"1...", "1 min", "min", "1"}) {
        display.setFont(kFont);
        EXPECT_EQ(u8g2gl_text_drawn_width(display, text), drawn_width(real, text)) << text;
    }
}

// "1 min" in a 16 px column shortens to "1...", which is drawn whole inside
// the column under every alignment: drawn unclipped, it lights nothing outside.
TEST(LabelAdvancePixels, OneMinInASixteenPixelColumnShortensToOneDotsAndFits) {
    real_display real;
    const int top = box_top(real.display(), kY, kH);
    const int width = drawn_width(real, "1...");
    const u8g2gl_rect column = {kX, kY, kColumnW, kH};

    const frame_t unclipped = render_reference(real, "1...", kX, top, nullptr);
    EXPECT_GT(lit_count(unclipped), 0);
    EXPECT_EQ(lit_outside(unclipped, kX, kX + kColumnW), 0) << "\"1...\" must fit the column without its clip";

    struct align_case {
        u8g2gl_align_t align;
        int x;
    };
    const align_case cases[] = {
        {U8G2GL_ALIGN_LEFT, kX},
        {U8G2GL_ALIGN_CENTER, kX + (kColumnW - (width - ink_start(real, "1..."))) / 2 - ink_start(real, "1...")},
        {U8G2GL_ALIGN_RIGHT, kX + (kColumnW - width)},
    };
    for (const align_case& c : cases) {
        styled<u8g2gl_label> label;
        a_label(label, "1 min", kColumnW, c.align, U8G2GL_LONG_DOTS);
        const frame_t drawn = render_label(real, label);
        EXPECT_EQ(drawn, render_reference(real, "1...", c.x, top, &column)) << "align " << static_cast<int>(c.align);
    }

    styled<u8g2gl_label> right;
    a_label(right, "1 min", kColumnW, U8G2GL_ALIGN_RIGHT, U8G2GL_LONG_DOTS);
    EXPECT_EQ(last_lit_column(render_label(real, right)), kX + kColumnW - 1) << "the last dot on the column's last column";
}

// A text that fits is aligned by the width it is drawn: right-aligned, its
// last lit column is the box's last column; centred, its lit span (from its
// first glyph's bearing) is centred, the spare columns split, an odd one to
// the right.
TEST(LabelAdvancePixels, RightAlignedTextEndsOnTheBoxsLastColumnAndCentringCentresTheLitSpan) {
    real_display real;
    constexpr int16_t kBoxW = 40;
    const int top = box_top(real.display(), kY, kH);
    const u8g2gl_rect box = {kX, kY, kBoxW, kH};

    for (const char* text : {"1 min", "min", "1"}) {
        const int width = drawn_width(real, text);
        ASSERT_LT(width, kBoxW) << text;
        for (u8g2gl_long_mode_t mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
            styled<u8g2gl_label> right;
            a_label(right, text, kBoxW, U8G2GL_ALIGN_RIGHT, mode);
            const frame_t right_drawn = render_label(real, right);
            EXPECT_EQ(last_lit_column(right_drawn), kX + kBoxW - 1) << text << ", mode " << static_cast<int>(mode);
            EXPECT_EQ(right_drawn, render_reference(real, text, kX + (kBoxW - width), top, &box)) << text;

            styled<u8g2gl_label> centre;
            a_label(centre, text, kBoxW, U8G2GL_ALIGN_CENTER, mode);
            // The lit span, ink_start to width, centred: an odd spare column right.
            const int centred = kX + (kBoxW - (width - ink_start(real, text))) / 2 - ink_start(real, text);
            EXPECT_EQ(render_label(real, centre), render_reference(real, text, centred, top, &box))
                << text << ", mode " << static_cast<int>(mode);
        }
    }
}

// Centred, a text's lit pixels sit centred in its box whether or not its first
// glyph has a left bearing: the right margin is the left margin or one more,
// in boxes of both parities, exactly as for a text with no bearing. "1" in
// kFont has a 2 px bearing; centring by the drawn width alone would put its
// ink a pixel right. The glyph, placed as a one-character label, agrees.
TEST(LabelAdvancePixels, ACentredTextsLitPixelsAreCentredWhateverItsFirstGlyphsBearing) {
    real_display real;
    ASSERT_GT(ink_start(real, "1"), 0) << "'1' must have a left bearing";
    for (int16_t box_w : {int16_t{16}, int16_t{17}, int16_t{30}, int16_t{31}}) {
        for (const char* text : {"1", "11", "1 min", "min", "1..."}) {
            for (const int mode : {int{U8G2GL_LONG_CLIP}, int{U8G2GL_LONG_DOTS}, int{U8G2GL_LONG_SCROLL}}) {
                if (drawn_width(real, text) > box_w) {
                    continue;
                }
                styled<u8g2gl_scroll_label> label;
                a_label(label, text, box_w, U8G2GL_ALIGN_CENTER, U8G2GL_LONG_CLIP);
                set_any_long_mode(label, mode);
                const frame_t drawn = render_label(real, label);
                const int left = first_lit_column(drawn) - kX;
                const int right = (kX + box_w - 1) - last_lit_column(drawn);
                EXPECT_GE(left, 0) << text << " in " << box_w;
                EXPECT_TRUE(right == left || right == left + 1)
                    << text << " in " << box_w << ", mode " << mode << ": left margin " << left
                    << ", right " << right;
            }
        }
    }
}
