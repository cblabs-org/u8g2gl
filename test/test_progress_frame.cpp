/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_progress_frame.cpp
 *
 * Purpose: Proves a progress bar's `frame` in real U8G2 pixels. Each case
 *          renders the bar through u8g2gl_render_object() and compares every
 *          pixel of the display with the picture `frame` promises, worked out
 *          independently of the widget: framed, a one-pixel frame with the
 *          fill inside it, exactly as before; unframed, no frame and the fill
 *          across the whole box.
 *
 * Description: - framed, solid and stipple, at 0, 50 and 100, against the
 *                frame-and-inset picture (unchanged behaviour);
 *              - unframed, solid and stipple, at 0, 50 and 100: 100 sets every
 *                pixel of the box (solid) and the fill width is value% of the
 *                full width;
 *              - a 2 px high unframed bar, solid and stipple;
 *              - unframed with its percentage text: the text is drawn and
 *                nothing leaves the box;
 *              - unframed under a style `border`: the framework's outline is
 *                drawn over the fill.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "styled.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);

        // --- Step 2: Initialise and clear, as a frame does ---
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    frame_t snapshot() {
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// pixel
// One pixel of a snapshot, in the SSD1306 vertical-top-LSB layout.
bool pixel(const frame_t& f, int x, int y) {
    return ((f[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
}

// render_bar
// One frame holding only the bar, drawn as the framework draws it.
frame_t render_bar(real_display& real, u8g2gl_progress_bar& bar) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&bar};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// A bar's box and the picture it should draw.
struct bar_case {
    int16_t x, y, w, h;
    bool frame;
    u8g2gl_fill_style_t style;
    uint8_t value;
};

// expected_lit
// Whether (px, py) is lit in the picture `c` promises, worked out from the
// definition: the frame on the box's edge when framed; the fill area inside
// it, or the whole box when unframed; value% of the fill area's width,
// truncated; solid lights all of it, stipple the checkerboard whose first
// pixel, at the fill area's corner, is lit.
bool expected_lit(const bar_case& c, int px, int py) {
    const int inset = c.frame ? 1 : 0;
    const bool in_box = px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h;
    if (!in_box) {
        return false;
    }
    if (c.frame && (px == c.x || px == c.x + c.w - 1 || py == c.y || py == c.y + c.h - 1)) {
        return true;
    }
    const int fx = c.x + inset;
    const int fy = c.y + inset;
    const int fw = (c.w - 2 * inset) * c.value / 100;
    const int fh = c.h - 2 * inset;
    if (px < fx || px >= fx + fw || py < fy || py >= fy + fh) {
        return false;
    }
    return c.style == U8G2GL_FILL_SOLID || ((px - fx) + (py - fy)) % 2 == 0;
}

// expect_picture
// Renders case `c` and checks every display pixel against expected_lit().
void expect_picture(real_display& real, const bar_case& c) {
    u8g2gl_progress_bar bar;
    bar.set_coords(c.x, c.y, c.w, c.h);
    bar.set_frame(c.frame);
    bar.set_fill_style(c.style);
    bar.set_value(c.value);
    const frame_t drawn = render_bar(real, bar);
    int mismatches = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            if (pixel(drawn, x, y) != expected_lit(c, x, y)) {
                ++mismatches;
            }
        }
    }
    EXPECT_EQ(mismatches, 0) << "frame " << c.frame << ", style " << static_cast<int>(c.style)
                             << ", value " << static_cast<int>(c.value) << ", box " << c.w << "x" << c.h;
}

}  // namespace

// Framed, the default: the picture is the one the bar has always drawn.
TEST(ProgressFramePixels, FramedIsTheFrameWithTheFillInside) {
    real_display real;
    for (u8g2gl_fill_style_t style : {U8G2GL_FILL_SOLID, U8G2GL_FILL_STIPPLE}) {
        for (uint8_t value : {0, 50, 100}) {
            expect_picture(real, {10, 8, 60, 10, true, style, value});
        }
    }
}

// Unframed: no frame, and the fill across the whole box.
TEST(ProgressFramePixels, UnframedFillsTheWholeBox) {
    real_display real;
    for (u8g2gl_fill_style_t style : {U8G2GL_FILL_SOLID, U8G2GL_FILL_STIPPLE}) {
        for (uint8_t value : {0, 50, 100}) {
            expect_picture(real, {10, 8, 60, 10, false, style, value});
        }
    }
}

// A value of 100, solid and unframed, lights every pixel of the box and none
// outside it.
TEST(ProgressFramePixels, UnframedFullIsEveryPixelOfTheBox) {
    real_display real;
    u8g2gl_progress_bar bar;
    bar.set_coords(10, 8, 60, 10);
    bar.set_frame(false);
    bar.set_fill_style(U8G2GL_FILL_SOLID);
    bar.set_value(100);
    const frame_t drawn = render_bar(real, bar);
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool in_box = x >= 10 && x < 70 && y >= 8 && y < 18;
            EXPECT_EQ(pixel(drawn, x, y), in_box) << "(" << x << ", " << y << ")";
        }
    }
}

// The departures board's bar: 2 px high, unframed. Framed, the same box would
// draw nothing at all.
TEST(ProgressFramePixels, TwoPixelHighUnframedBar) {
    real_display real;
    for (u8g2gl_fill_style_t style : {U8G2GL_FILL_SOLID, U8G2GL_FILL_STIPPLE}) {
        for (uint8_t value : {1, 40, 100}) {
            expect_picture(real, {0, 30, 128, 2, false, style, value});
        }
    }
}

// The percentage text is drawn on an unframed bar, inside its box.
TEST(ProgressFramePixels, UnframedPercentTextStaysInTheBox) {
    real_display real;
    styled<u8g2gl_progress_bar> bar;
    bar.set_coords(10, 8, 60, 14);
    bar.set_frame(false);
    bar.set_fill_style(U8G2GL_FILL_SOLID);
    bar.set_value(25);
    bar.set_font(u8g2_font_6x10_tf);
    const frame_t without_text = render_bar(real, bar);
    bar.set_show_percent_text(true);
    const frame_t with_text = render_bar(real, bar);
    EXPECT_NE(with_text, without_text);
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool in_box = x >= 10 && x < 70 && y >= 8 && y < 22;
            if (!in_box) {
                EXPECT_FALSE(pixel(with_text, x, y)) << "(" << x << ", " << y << ")";
            }
        }
    }
}

// Unframed, the bar no longer frames its box, so a style `border` draws the
// framework's outline on it, as on any element; framed, `border` changes
// nothing.
TEST(ProgressFramePixels, BorderOutlinesAnUnframedBarOnly) {
    real_display real;
    for (bool frame : {true, false}) {
        styled<u8g2gl_progress_bar> bar;
        bar.set_coords(10, 8, 60, 10);
        bar.set_frame(frame);
        bar.set_fill_style(U8G2GL_FILL_SOLID);
        bar.set_value(0);
        const frame_t plain = render_bar(real, bar);
        bar.set_border(true);
        const frame_t bordered = render_bar(real, bar);
        if (frame) {
            EXPECT_EQ(bordered, plain);
        } else {
            for (int y = 0; y < kDisplayHeight; ++y) {
                for (int x = 0; x < kDisplayWidth; ++x) {
                    const bool on_edge = x >= 10 && x < 70 && y >= 8 && y < 18 &&
                                         (x == 10 || x == 69 || y == 8 || y == 17);
                    EXPECT_EQ(pixel(bordered, x, y), on_edge) << "(" << x << ", " << y << ")";
                }
            }
        }
    }
}
