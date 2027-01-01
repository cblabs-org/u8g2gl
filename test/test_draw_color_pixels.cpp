/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_draw_color_pixels.cpp
 *
 * Purpose: Proves in real U8G2 pixels that a shape inverts exactly what it
 *          would light. U8G2's own colour 2 does not: it draws some pixels of a
 *          curve twice, and the second time undoes the first. So the promise
 *          is about pixels, and only U8G2 can say which those are.
 *
 * Description: Two displays over U8G2's real C sources (extern/u8g2, 2.36.18).
 *              One draws the shape in colour 1 on a dark screen, which is the
 *              shape. The other inverts it on a noisy screen: every pixel of
 *              the shape must have flipped and no other, and inverting again
 *              must restore the noise. Checked for every shape, over sizes past
 *              the display's edges, in all six rotations and mirrors, both
 *              buffer layouts and with a clip window. Straight shapes are held
 *              to it through u8g2gl_color_scope, which is what generated code
 *              uses for them. One test shows U8G2 itself failing, so the rest
 *              cannot pass because nothing needed doing.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>
#include <functional>

#include "draw/u8g2gl_draw.h"
#include "draw/u8g2gl_draw_color.h"

namespace {

using shape_fn = std::function<void(U8G2&)>;

constexpr size_t kBytes = 128 * 64 / 8;

// panel
// A real 128x64 full buffer over memory this test owns.
class panel {
public:
    explicit panel(const u8g2_cb_t* rotation = U8G2_R0,
                   u8g2_draw_ll_hvline_cb layout = u8g2_ll_hvline_vertical_top_lsb) {
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), 8, layout, rotation);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
        display_.setDrawColor(1);
    }
    U8G2& display() { return display_; }
    std::array<uint8_t, kBytes>& memory() { return memory_; }

private:
    U8G2 display_;
    std::array<uint8_t, kBytes> memory_{};
};

// The noise behind every inverted shape: fixed, and about half lit.
uint8_t noise(size_t i) { return static_cast<uint8_t>((i * 167 + (i >> 3) * 29) ^ 0x5A); }

void invert_in_scope(U8G2& display, const shape_fn& shape) {
    for (u8g2gl_invert_scope invert(display); invert.next();) {
        shape(display);
    }
}

void invert_by_color(U8G2& display, const shape_fn& shape) {
    const u8g2gl_color_scope color(display, U8G2GL_COLOR_XOR);
    shape(display);
}

using invert_fn = void (*)(U8G2&, const shape_fn&);

// setup
// One arrangement of the display: rotation, buffer layout, clipped or not.
struct setup {
    const u8g2_cb_t* rotation = U8G2_R0;
    u8g2_draw_ll_hvline_cb layout = u8g2_ll_hvline_vertical_top_lsb;
    bool clipped = false;
};

// flips_what_it_lights
// Whether `invert` flips the shape's colour-1 pixels and no others, puts the
// noise back when repeated, and leaves U8G2's state as it was.
::testing::AssertionResult flips_what_it_lights(const shape_fn& shape, invert_fn invert, const setup& in = {}) {
    panel lit(in.rotation, in.layout);
    panel flipped(in.rotation, in.layout);
    if (in.clipped) {
        lit.display().setClipWindow(9, 7, 50, 41);
        flipped.display().setClipWindow(9, 7, 50, 41);
    }
    for (size_t i = 0; i < kBytes; ++i) {
        flipped.memory()[i] = noise(i);
    }
    shape(lit.display());

    invert(flipped.display(), shape);
    for (size_t i = 0; i < kBytes; ++i) {
        if (static_cast<uint8_t>(flipped.memory()[i] ^ noise(i)) != lit.memory()[i]) {
            return ::testing::AssertionFailure() << "byte " << i << " flipped wrongly";
        }
    }
    invert(flipped.display(), shape);
    for (size_t i = 0; i < kBytes; ++i) {
        if (flipped.memory()[i] != noise(i)) {
            return ::testing::AssertionFailure() << "byte " << i << " not restored";
        }
    }
    const u8g2_t* u8g2 = flipped.display().getU8g2();
    if (u8g2->draw_color != 1 || u8g2->tile_buf_ptr != flipped.memory().data() || u8g2->ll_hvline != in.layout) {
        return ::testing::AssertionFailure() << "the display's state was not put back";
    }
    return ::testing::AssertionSuccess();
}

const u8g2gl_draw_segment_t kSegments[] = {U8G2GL_DRAW_SEGMENT_ALL, U8G2GL_DRAW_SEGMENT_UPPER_RIGHT,
                                           U8G2GL_DRAW_SEGMENT_UPPER_LEFT, U8G2GL_DRAW_SEGMENT_LOWER_LEFT,
                                           U8G2GL_DRAW_SEGMENT_LOWER_RIGHT};

}  // namespace

TEST(InvertScope, U8g2sOwnXorLosesPixelsOfEveryCurve) {
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_circle(d, 40, 30, 12); }, invert_by_color));
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_circle(d, 40, 30, 12, true); }, invert_by_color));
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_ellipse(d, 40, 30, 20, 9); }, invert_by_color));
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_box(d, 5, 5, 40, 30, true, 6); }, invert_by_color));
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_arc(d, 40, 30, 20, 0, 360); }, invert_by_color));
    EXPECT_FALSE(flips_what_it_lights([](U8G2& d) { u8g2gl_draw_triangle(d, 5, 5, 60, 9, 30, 50, false); },
                                      invert_by_color));
}

TEST(InvertScope, CirclesAndDiscsOfEverySizeAndQuarter) {
    for (int16_t r = 0; r <= 80; ++r) {
        for (const u8g2gl_draw_segment_t segments : kSegments) {
            for (const bool filled : {false, true}) {
                ASSERT_TRUE(flips_what_it_lights(
                    [=](U8G2& d) { u8g2gl_draw_circle(d, 61, 30, r, filled, segments); }, invert_in_scope))
                    << "r " << r << " filled " << filled << " segments " << int(segments);
            }
        }
    }
}

TEST(InvertScope, Ellipses) {
    for (int16_t rx = 1; rx <= 70; rx = static_cast<int16_t>(rx + 3)) {
        for (int16_t ry = 1; ry <= 40; ++ry) {
            for (const bool filled : {false, true}) {
                ASSERT_TRUE(flips_what_it_lights(
                    [=](U8G2& d) { u8g2gl_draw_ellipse(d, 61, 30, rx, ry, filled); }, invert_in_scope))
                    << rx << " by " << ry << " filled " << filled;
            }
        }
    }
}

TEST(InvertScope, RoundedBoxesDownToTheSmallestTheRadiusFits) {
    for (int16_t r = 1; r <= 20; ++r) {
        // 2r is the least U8G2GL's clamp allows, and U8G2 itself asks for more.
        for (int16_t w = static_cast<int16_t>(2 * r); w <= 2 * r + 4; ++w) {
            for (int16_t h = static_cast<int16_t>(2 * r); h <= 2 * r + 4; ++h) {
                for (const bool filled : {false, true}) {
                    ASSERT_TRUE(flips_what_it_lights(
                        [=](U8G2& d) { u8g2gl_draw_box(d, 3, 2, w, h, filled, r); }, invert_in_scope))
                        << w << " by " << h << " radius " << r << " filled " << filled;
                }
            }
        }
    }
}

TEST(InvertScope, ArcsThinAndThick) {
    for (int16_t r = 1; r <= 40; r = static_cast<int16_t>(r + 3)) {
        for (int16_t width : {1, 2, 3, 5, 40}) {
            for (int16_t start = 0; start < 360; start = static_cast<int16_t>(start + 25)) {
                for (int16_t sweep : {1, 10, 45, 90, 181, 270, 360}) {
                    ASSERT_TRUE(flips_what_it_lights(
                        [=](U8G2& d) {
                            u8g2gl_draw_arc(d, 60, 31, r, start, static_cast<int16_t>(start + sweep), width);
                        },
                        invert_in_scope))
                        << "r " << r << " width " << width << " from " << start << " sweep " << sweep;
                }
            }
        }
    }
}

TEST(InvertScope, TriangleOutlines) {
    for (int16_t x = -20; x <= 140; x = static_cast<int16_t>(x + 9)) {
        for (int16_t y = -20; y <= 80; y = static_cast<int16_t>(y + 7)) {
            ASSERT_TRUE(flips_what_it_lights(
                [=](U8G2& d) { u8g2gl_draw_triangle(d, 10, 8, 90, 20, x, y, false); }, invert_in_scope))
                << x << ", " << y;
        }
    }
}

TEST(InvertScope, EveryRotationLayoutAndClip) {
    const shape_fn shapes[] = {
        [](U8G2& d) { u8g2gl_draw_circle(d, 30, 30, 27); },
        [](U8G2& d) { u8g2gl_draw_circle(d, 3, 60, 21, true); },
        [](U8G2& d) { u8g2gl_draw_circle(d, -4, -6, 30, true); },
        [](U8G2& d) { u8g2gl_draw_ellipse(d, 30, 30, 40, 11, true); },
        [](U8G2& d) { u8g2gl_draw_arc(d, 32, 32, 29, 30, 290, 6); },
        [](U8G2& d) { u8g2gl_draw_box(d, 0, 0, 64, 64, false, 9); },
        [](U8G2& d) { u8g2gl_draw_box(d, -5, 11, 90, 45, true, 9); },
    };
    for (const u8g2_cb_t* rotation :
         {U8G2_R0, U8G2_R1, U8G2_R2, U8G2_R3, U8G2_MIRROR, U8G2_MIRROR_VERTICAL}) {
        for (const u8g2_draw_ll_hvline_cb layout :
             {u8g2_ll_hvline_vertical_top_lsb, u8g2_ll_hvline_horizontal_right_lsb}) {
            for (const bool clipped : {false, true}) {
                for (const shape_fn& shape : shapes) {
                    ASSERT_TRUE(flips_what_it_lights(shape, invert_in_scope, {rotation, layout, clipped}));
                }
            }
        }
    }
}

TEST(InvertScope, AShapeOffTheDisplayRunsOnceAndChangesNothing) {
    panel p;
    int runs = 0;
    for (u8g2gl_invert_scope invert(p.display()); invert.next();) {
        u8g2gl_draw_circle(p.display(), 300, 300, 10, true);
        ++runs;
    }
    EXPECT_EQ(runs, 1);
    for (const uint8_t byte : p.memory()) {
        ASSERT_EQ(byte, 0);
    }
}

TEST(InvertScope, LeavingTheLoopEarlyPutsTheDisplayBack) {
    panel p;
    for (u8g2gl_invert_scope invert(p.display()); invert.next();) {
        break;
    }
    EXPECT_EQ(p.display().getU8g2()->tile_buf_ptr, p.memory().data());
    EXPECT_EQ(p.display().getU8g2()->ll_hvline, u8g2_ll_hvline_vertical_top_lsb);
}

TEST(ColorScope, StraightShapesInvertExactly) {
    for (int16_t x = -9; x <= 130; x = static_cast<int16_t>(x + 17)) {
        for (int16_t w = 1; w <= 70; w = static_cast<int16_t>(w + 6)) {
            const shape_fn shapes[] = {
                [=](U8G2& d) { u8g2gl_draw_box(d, x, 5, w, 1); },
                [=](U8G2& d) { u8g2gl_draw_box(d, x, 5, w, 20); },
                [=](U8G2& d) { u8g2gl_draw_frame(d, x, 5, w, 1); },
                [=](U8G2& d) { u8g2gl_draw_frame(d, x, 5, w, 2); },
                [=](U8G2& d) { u8g2gl_draw_frame(d, x, 5, w, 20); },
                [=](U8G2& d) { u8g2gl_draw_hline(d, x, 5, w); },
                [=](U8G2& d) { u8g2gl_draw_vline(d, x, 5, w); },
                [=](U8G2& d) { u8g2gl_draw_pixel(d, x, w); },
                [=](U8G2& d) { u8g2gl_draw_line(d, x, 50, w, 5); },
                [=](U8G2& d) { u8g2gl_draw_triangle(d, x, 4, w, 20, 70, 60); },
                [=](U8G2& d) { u8g2gl_draw_triangle(d, x, 40, w, 20, 3, w); },
            };
            int i = 0;
            for (const shape_fn& shape : shapes) {
                ASSERT_TRUE(flips_what_it_lights(shape, invert_by_color)) << "shape " << i << " x " << x << " w " << w;
                ++i;
            }
        }
    }
}

TEST(ColorScope, ClearsInColourZeroAndRestoresTheOldColour) {
    panel p;
    p.memory().fill(0xFF);
    p.display().setDrawColor(2);
    {
        const u8g2gl_color_scope color(p.display(), U8G2GL_COLOR_0);
        u8g2gl_draw_box(p.display(), 0, 0, 128, 8);
    }
    EXPECT_EQ(p.memory()[5], 0);
    EXPECT_EQ(p.memory()[128], 0xFF);
    EXPECT_EQ(p.display().getDrawColor(), 2);
}
