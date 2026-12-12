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
 *          it, by its glyphs' advances, not by getUTF8Width(), which adds a
 *          first glyph's left bearing and takes the last glyph's ink extent in
 *          place of its advance. In a font whose "1" has a left bearing, a
 *          16 px column holds "1..." drawn, so "1 min" shortens to it (and
 *          not to "..." alone, as it did), and a text that fits is centred
 *          and right-aligned by the width it is drawn.
 *
 * Description: u8g2_font_luRS08_tr from extern/u8g2: its "1" has a 2 px left
 *              bearing, and "1..." is drawn 16 px wide but getUTF8Width()
 *              says 17. Each case renders the label through
 *              u8g2gl_render_object() and compares the frame with a reference
 *              U8G2 draws by hand at the expected x, the widths found by
 *              drawing, so the reference is independent of the label.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "u8g2gl/u8g2gl_core.h"
#include "u8g2gl/u8g2gl_label.h"
#include "u8g2gl/u8g2gl_tree.h"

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

// drawn_width
// A text's width in kFont as U8G2 draws it: the advance drawUTF8() returns,
// drawn into an empty clip window so nothing reaches the buffer.
int drawn_width(U8G2& display, const char* text) {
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
    display.drawUTF8(static_cast<u8g2_uint_t>(x), static_cast<u8g2_uint_t>(top), text);
    display.setMaxClipWindow();
    return real.snapshot();
}

// a_label
// A label of `text` in kFont at (kX, kY), `w` wide, aligned `align`.
void a_label(u8g2gl_label& label, const char* text, int16_t w, u8g2gl_align_t align, u8g2gl_long_mode_t mode) {
    label.set_coords(kX, kY, w, kH);
    label.set_font(kFont);
    label.set_align(align);
    label.set_long_mode(mode);
    label.set_text(text);
}

}  // namespace

// The font is the case this is about: "1" has a left bearing, so "1..." is
// drawn exactly the column's width while getUTF8Width() says one pixel more.
TEST(LabelAdvancePixels, TheFontHasTheLeftBearingTheCaseNeeds) {
    real_display real;
    U8G2& display = real.display();
    display.setFont(kFont);
    EXPECT_GT(u8g2_GetXOffsetGlyph(display.getU8g2(), '1'), 0) << "'1' must have a left bearing";
    EXPECT_EQ(drawn_width(display, "1..."), kColumnW);
    EXPECT_GT(static_cast<int>(display.getUTF8Width("1...")), kColumnW);
    EXPECT_GT(drawn_width(display, "1 min"), kColumnW) << "the text must overflow";
    EXPECT_EQ(u8g2gl_text_advance(display, "1 min"), drawn_width(display, "1 min"));
}

// "1 min" in a 16 px column shortens to "1...", which is drawn whole inside
// the column under every alignment: drawn unclipped, it lights nothing outside.
TEST(LabelAdvancePixels, OneMinInASixteenPixelColumnShortensToOneDotsAndFits) {
    real_display real;
    const int top = box_top(real.display(), kY, kH);
    const u8g2gl_rect column = {kX, kY, kColumnW, kH};

    const frame_t unclipped = render_reference(real, "1...", kX, top, nullptr);
    EXPECT_GT(lit_count(unclipped), 0);
    EXPECT_EQ(lit_outside(unclipped, kX, kX + kColumnW), 0) << "\"1...\" must fit the column without its clip";

    for (u8g2gl_align_t align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
        u8g2gl_label label;
        a_label(label, "1 min", kColumnW, align, U8G2GL_LONG_DOTS);
        const frame_t drawn = render_label(real, label);
        EXPECT_EQ(drawn, render_reference(real, "1...", kX, top, &column)) << "align " << static_cast<int>(align);
    }
}

// A text that fits is centred and right-aligned by the width it is drawn: in
// a 40 px box, "1 min" starts (40 - drawn) / 2 and 40 - drawn px in.
TEST(LabelAdvancePixels, CentreAndRightAlignByTheDrawnWidth) {
    real_display real;
    constexpr int16_t kBoxW = 40;
    const int top = box_top(real.display(), kY, kH);
    const int width = drawn_width(real.display(), "1 min");
    ASSERT_LT(width, kBoxW);
    ASSERT_NE(static_cast<int>(real.display().getUTF8Width("1 min")), width)
        << "getUTF8Width() must differ, or this proves nothing";
    const u8g2gl_rect box = {kX, kY, kBoxW, kH};

    struct align_case {
        u8g2gl_align_t align;
        int x;
    };
    const align_case cases[] = {
        {U8G2GL_ALIGN_CENTER, kX + (kBoxW - width) / 2},
        {U8G2GL_ALIGN_RIGHT, kX + (kBoxW - width)},
    };
    for (const align_case& c : cases) {
        for (u8g2gl_long_mode_t mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
            u8g2gl_label label;
            a_label(label, "1 min", kBoxW, c.align, mode);
            const frame_t drawn = render_label(real, label);
            EXPECT_EQ(drawn, render_reference(real, "1 min", c.x, top, &box))
                << "align " << static_cast<int>(c.align) << ", mode " << static_cast<int>(mode);
        }
    }
}
