/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_square_frame.cpp
 *
 * Purpose: Settles whether U8G2's plain drawFrame can stand in for drawRFrame
 *          at radius 0, which a button's border and a style's `border` have
 *          always used. drawRFrame links U8G2's circle code, so a design with
 *          no radius pays for it. The answer depends on the draw colour:
 *          - in 0 and 1 the two set the same pixels;
 *          - in xor they do not. drawRFrame draws each corner as a circle of
 *            radius 0, which plots its one pixel twice, so xor cancels it and
 *            the corners stay as they were. drawFrame inverts them.
 *
 * Description: Links U8G2's real C sources, never the host stub, as
 *              test_rbox_bound.cpp does. Draws into a 128x64 full buffer over
 *              one background and compares buffers, for every size from 1x1 to
 *              40x40, inside the display and across each of its edges.
 */
#include <gtest/gtest.h>

#include <algorithm>
#include <vector>

// U8G2's C API: the C++ wrapper needs Arduino headers this target leaves off.
#include "u8g2.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr int kLargestSide = 40;

// The ways of drawing a square frame compared here.
enum class frame_call : uint8_t {
    rounded,     // drawRFrame at radius 0: what the runtime calls
    plain,       // drawFrame
    edges_only,  // four lines that leave the corners alone
};

// A U8G2 full-buffer display with no hardware behind it. The setup is the body
// of u8g2_Setup_ssd1306_128x64_noname_f(), for test_rbox_bound.cpp's reason.
class real_u8g2 {
public:
    real_u8g2() {
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(&u8g2_, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(&u8g2_, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb,
                         U8G2_R0);
        u8g2_InitDisplay(&u8g2_);
    }

    // One frame over a buffer of @p background bytes; returns the buffer.
    std::vector<uint8_t> frame(frame_call call, int x, int y, int w, int h, uint8_t color, uint8_t background) {
        uint8_t* buf = u8g2_GetBufferPtr(&u8g2_);
        std::fill(buf, buf + kWidth * kHeight / 8, background);
        u8g2_SetDrawColor(&u8g2_, color);
        const auto ux = static_cast<u8g2_uint_t>(x);
        const auto uy = static_cast<u8g2_uint_t>(y);
        const auto uw = static_cast<u8g2_uint_t>(w);
        const auto uh = static_cast<u8g2_uint_t>(h);
        switch (call) {
            case frame_call::rounded:
                u8g2_DrawRFrame(&u8g2_, ux, uy, uw, uh, 0);
                break;
            case frame_call::plain:
                u8g2_DrawFrame(&u8g2_, ux, uy, uw, uh);
                break;
            case frame_call::edges_only:
                draw_edges(ux, uy, uw, uh);
                break;
        }
        return std::vector<uint8_t>(buf, buf + kWidth * kHeight / 8);
    }

private:
    // The four edges, each stopping short of the corners. A side under 3 pixels
    // has nothing between its corners.
    void draw_edges(u8g2_uint_t x, u8g2_uint_t y, u8g2_uint_t w, u8g2_uint_t h) {
        if (w >= 3) {
            u8g2_DrawHLine(&u8g2_, static_cast<u8g2_uint_t>(x + 1), y, static_cast<u8g2_uint_t>(w - 2));
            u8g2_DrawHLine(&u8g2_, static_cast<u8g2_uint_t>(x + 1), static_cast<u8g2_uint_t>(y + h - 1),
                           static_cast<u8g2_uint_t>(w - 2));
        }
        if (h >= 3) {
            u8g2_DrawVLine(&u8g2_, x, static_cast<u8g2_uint_t>(y + 1), static_cast<u8g2_uint_t>(h - 2));
            u8g2_DrawVLine(&u8g2_, static_cast<u8g2_uint_t>(x + w - 1), static_cast<u8g2_uint_t>(y + 1),
                           static_cast<u8g2_uint_t>(h - 2));
        }
    }

    u8g2_t u8g2_{};
};

constexpr int kCases = kLargestSide * kLargestSide * 5;  // every size, at five places

// Counts the (size, place) cases in which @p other differs from drawRFrame at
// radius 0, out of kCases.
int count_differences(frame_call other, uint8_t color, uint8_t background) {
    real_u8g2 display;
    int differing = 0;
    for (int w = 1; w <= kLargestSide; ++w) {
        for (int h = 1; h <= kLargestSide; ++h) {
            // Inside; then straddling the left, top, right and bottom edges.
            const int places[][2] = {
                {44, 12}, {-(w / 2), 12}, {44, -(h / 2)}, {kWidth - (w + 1) / 2, 12}, {44, kHeight - (h + 1) / 2},
            };
            for (const auto& at : places) {
                if (display.frame(frame_call::rounded, at[0], at[1], w, h, color, background) !=
                    display.frame(other, at[0], at[1], w, h, color, background)) {
                    ++differing;
                }
            }
        }
    }
    return differing;
}

}  // namespace

TEST(RealU8g2SquareFrame, DrawFrameMatchesARadius0RFrameInColours0And1) {
    EXPECT_EQ(count_differences(frame_call::plain, 1, 0x00), 0);
    EXPECT_EQ(count_differences(frame_call::plain, 0, 0xFF), 0);
}

TEST(RealU8g2SquareFrame, DrawFrameNeverMatchesARadius0RFrameInXor) {
    EXPECT_EQ(count_differences(frame_call::plain, 2, 0x00), kCases);
}

TEST(RealU8g2SquareFrame, ARadius0RFrameInXorIsItsEdgesWithoutTheCorners) {
    EXPECT_EQ(count_differences(frame_call::edges_only, 2, 0x00), 0);
}
