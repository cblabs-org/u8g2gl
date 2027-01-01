/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_button_shadow_pixels.cpp
 *
 * Purpose: Holds a button's shadow to its definition, in real U8G2 pixels: the
 *          button's own shape moved right and down, less the button and a gap of
 *          one pixel all round it, none of it outside the button's box.
 *
 * Description: Draws u8g2gl_shadow_button over U8G2's real C sources, for every
 *              radius, shadow and border up to a size, plain and inverted, in
 *              each colour. The expected pixels are made from a second picture:
 *              the same button without a shadow in the smaller box, whose
 *              outline is filled to give its shape. So the shadow's corner is
 *              checked against the pixels U8G2 rounds the button with.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>
#include <string>

#include "draw/u8g2gl_draw.h"
#include "styled.h"
#include "widgets/button/u8g2gl_shadow_button.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;

// panel
// A real 128x64 full buffer over memory this test owns.
class panel {
public:
    panel() {
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), 8, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
        display_.setDrawColor(1);
    }
    U8G2& display() { return display_; }
    void fill() { memory_.fill(0xFF); }
    bool lit(int x, int y) const {
        return x >= 0 && y >= 0 && x < kWidth && y < kHeight && ((memory_[(y / 8) * kWidth + x] >> (y % 8)) & 1) != 0;
    }

private:
    U8G2 display_;
    std::array<uint8_t, kWidth * kHeight / 8> memory_{};
};

// look
// One button to check.
struct look {
    int16_t width = 40;
    int16_t height = 24;
    uint8_t shadow = 2;
    int16_t radius = 0;
    int16_t border = 1;
    bool invert = false;
    u8g2gl_color_t color = U8G2GL_COLOR_1;
};

constexpr int16_t kX = 10;
constexpr int16_t kY = 9;

// draw
// The look's button, in a box of the given size.
void draw(U8G2& display, const look& in, int16_t width, int16_t height, uint8_t shadow) {
    styled<u8g2gl_shadow_button> button;
    button.set_coords(kX, kY, width, height);
    button.set_radius(in.radius);
    button.set_border(in.border);
    button.set_invert(in.invert);
    button.set_draw_color(in.color);
    button.set_shadow(shadow);
    button.render(display);
}

// is_as_defined
// Whether the shadowed button is the plain one in the smaller box, and its
// shape moved right and down less that button and a pixel round it.
::testing::AssertionResult is_as_defined(const look& in) {
    const int offset = in.shadow + 1;
    const int16_t width = static_cast<int16_t>(in.width - offset);
    const int16_t height = static_cast<int16_t>(in.height - offset);
    const bool dark_background = in.color != U8G2GL_COLOR_0;

    panel actual;
    panel plain;
    panel shape;
    if (!dark_background) {
        actual.fill();
        plain.fill();
    }
    draw(actual.display(), in, in.width, in.height, in.shadow);
    draw(plain.display(), in, width, height, 0);
    u8g2gl_draw_box(shape.display(), kX, kY, width, height, true, in.radius);

    for (int y = 0; y < kHeight; ++y) {
        for (int x = 0; x < kWidth; ++x) {
            bool near_button = false;
            for (int dy = -1; dy <= 1; ++dy) {
                for (int dx = -1; dx <= 1; ++dx) {
                    near_button = near_button || shape.lit(x + dx, y + dy);
                }
            }
            const bool shaded = !near_button && shape.lit(x - offset, y - offset);
            const bool expected = shaded ? dark_background : plain.lit(x, y);
            if (actual.lit(x, y) != expected) {
                return ::testing::AssertionFailure()
                       << "pixel " << x - kX << "," << y - kY << " shadow " << int{in.shadow} << " radius "
                       << in.radius << " border " << in.border;
            }
        }
    }
    return ::testing::AssertionSuccess();
}

}  // namespace

TEST(ButtonShadow, IsTheButtonsShapeMovedForEveryRadiusBorderAndState) {
    for (int shadow = 1; shadow <= 5; ++shadow) {
        for (int16_t radius = 0; radius <= 12; ++radius) {
            for (int16_t border = 0; border <= 3; ++border) {
                for (const bool invert : {false, true}) {
                    look in;
                    in.shadow = static_cast<uint8_t>(shadow);
                    in.radius = radius;
                    in.border = border;
                    in.invert = invert;
                    ASSERT_TRUE(is_as_defined(in)) << " invert " << invert;
                }
            }
        }
    }
}

TEST(ButtonShadow, IsDrawnInTheButtonsColour) {
    for (const u8g2gl_color_t color : {U8G2GL_COLOR_0, U8G2GL_COLOR_1, U8G2GL_COLOR_XOR}) {
        look in;
        in.color = color;
        in.radius = 5;
        EXPECT_TRUE(is_as_defined(in)) << " colour " << static_cast<int>(color);
    }
}

TEST(ButtonShadow, IsRightInSmallAndNarrowBoxes) {
    for (int16_t size = 4; size <= 16; ++size) {
        for (const int16_t radius : {int16_t{0}, int16_t{3}, int16_t{20}}) {
            look in;
            in.shadow = 2;
            in.radius = radius;
            in.width = size;
            ASSERT_TRUE(is_as_defined(in)) << " width " << size;
            in.width = 40;
            in.height = size;
            ASSERT_TRUE(is_as_defined(in)) << " height " << size;
        }
    }
}

TEST(ButtonShadow, WithNoRoomForTheButtonIsNotDrawn) {
    look in;
    for (const uint8_t shadow : {uint8_t{23}, uint8_t{40}, uint8_t{255}}) {
        panel with;
        panel without;
        draw(with.display(), in, in.width, in.height, shadow);
        draw(without.display(), in, in.width, in.height, 0);
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                ASSERT_EQ(with.lit(x, y), without.lit(x, y)) << x << "," << y;
            }
        }
    }
}

TEST(ButtonShadow, LeavesTheButtonsOwnSizeAlone) {
    panel screen;
    u8g2gl_shadow_button button;
    button.set_coords(3, 4, 30, 16);
    button.set_shadow(3);
    button.render(screen.display());
    EXPECT_EQ(button.get_width(), 30);
    EXPECT_EQ(button.get_height(), 16);
    EXPECT_EQ(button.get_shadow(), 3);
}

TEST(ButtonShadow, SettingItAsksForARedraw) {
    u8g2gl_shadow_button button;
    button.set_shadow(0);
    button.clear_dirty();
    button.set_shadow(2);
    EXPECT_TRUE(button.is_dirty());
}
