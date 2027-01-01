/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_checkbox.cpp
 *
 * Purpose: Holds the checkbox to its states, its two-way binding, and what it
 *          draws: a box level with the font's capitals and a tick that reads
 *          as one from a font 5 pixels high to a large one.
 *
 * Description: Compiled against real U8G2, so the expected pictures below are
 *              what a panel shows.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <string>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "input/u8g2gl_input.h"
#include "styled.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kDisplayWidth = 128;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        // Copied from u8g2_d_setup.c rather than linked, for the reason
        // test_rbox_bound.cpp gives: that file pulls in every display driver.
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

    // Renders one element and returns its top-left `w` x `h` pixels as text,
    // '#' lit and '.' dark, one string for each row.
    std::vector<std::string> picture(u8g2gl_obj& obj, int w, int h) {
        display_.clearBuffer();
        u8g2gl_obj* const objs[] = {&obj};
        const uint8_t parents[] = {U8G2GL_NO_PARENT};
        u8g2gl_render_object(display_, objs, parents, 0);
        const uint8_t* buffer = display_.getBufferPtr();
        std::vector<std::string> rows;
        for (int y = 0; y < h; ++y) {
            std::string row;
            for (int x = 0; x < w; ++x) {
                row += ((buffer[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? '#' : '.';
            }
            rows.push_back(row);
        }
        return rows;
    }

private:
    U8G2 display_;
};

using picture_t = std::vector<std::string>;

// make
// A checkbox in the corner of the panel, 48 x 20 unless a test says otherwise.
void make(styled<u8g2gl_checkbox>& box, const uint8_t* font, const char* text, bool ticked) {
    box.set_coords(0, 0, 48, 20);
    box.set_font(font);
    box.set_text(text);
    box.set_value(ticked);
}

}  // namespace

// --- State ---

TEST(Checkbox, StartsEmptyAndMarksTheFrameOnlyOnAChange) {
    u8g2gl_checkbox box;
    EXPECT_FALSE(box.get_value());
    EXPECT_EQ(box.get_text(), nullptr);
    EXPECT_EQ(box.tick(0), U8G2GL_IDLE);
    EXPECT_FALSE(box.is_dirty());
    box.set_value(true);
    EXPECT_TRUE(box.is_dirty());
    box.clear_dirty();
    box.set_value(true);
    EXPECT_FALSE(box.is_dirty());
    box.set_text("Sound");
    EXPECT_STREQ(box.get_text(), "Sound");
    EXPECT_TRUE(box.is_dirty());
}

TEST(Checkbox, APressWritesTheBoundSubjectAndTheSubjectDrivesIt) {
    u8g2gl_subject_bool_n<2> sound(false);
    styled<u8g2gl_checkbox> box;
    u8g2gl_checkbox mirror;
    make(box, u8g2_font_6x10_tf, "Sound", true);
    ASSERT_TRUE(box.bind_value(&sound));
    ASSERT_TRUE(mirror.bind_value(&sound));
    EXPECT_FALSE(box.get_value());  // the subject's value, at once

    const alone_in_focus focus(box, nullptr);
    EXPECT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS));
    EXPECT_TRUE(sound.get());
    EXPECT_TRUE(box.get_value());
    EXPECT_TRUE(mirror.get_value());
    sound.set(false);
    EXPECT_FALSE(box.get_value());

    // A press is enough, so it is never adjusted, even alone in its ring.
    EXPECT_FALSE(box.is_adjusting());
}

TEST(Checkbox, AnUnboundOneIsTickedByAPress) {
    styled<u8g2gl_checkbox> box;
    const alone_in_focus focus(box, nullptr);
    EXPECT_TRUE(box.on_press_input());
    EXPECT_TRUE(box.get_value());
    EXPECT_TRUE(box.on_press_input());
    EXPECT_FALSE(box.get_value());
}

// --- What it draws ---

// The smallest font worth using on a panel: capitals 5 pixels high.
TEST(Checkbox, IsLegibleInAFontFivePixelsHigh) {
    real_display real;
    styled<u8g2gl_checkbox> box;
    make(box, u8g2_font_4x6_tf, "Hi", true);
    box.set_height(6);
    EXPECT_EQ(real.picture(box, 15, 6), (picture_t{
        "#####...#.#..#.",
        "##.##...#.#....",
        "#####...###.##.",
        "#.#.#...#.#..#.",
        "#####...#.#.###",
        "...............",
    }));
    box.set_value(false);
    EXPECT_EQ(real.picture(box, 15, 6), (picture_t{
        "#####...#.#..#.",
        "#...#...#.#....",
        "#...#...###.##.",
        "#...#...#.#..#.",
        "#####...#.#.###",
        "...............",
    }));
}

TEST(Checkbox, TheBoxIsLevelWithTheCapitals) {
    real_display real;
    styled<u8g2gl_checkbox> box;
    make(box, u8g2_font_6x10_tf, "H", true);
    box.set_height(10);
    // The font's tallest accented capital takes the row above.
    EXPECT_EQ(real.picture(box, 15, 9), (picture_t{
        "...............",
        "#######...#...#",
        "#.....#...#...#",
        "#....##...#...#",
        "#...#.#...#####",
        "##.#..#...#...#",
        "#.#...#...#...#",
        "#######...#...#",
        "...............",
    }));

    // From 9 pixels the tick is thicker, and clear of the frame.
    make(box, u8g2_font_7x13_tf, "H", true);
    box.set_height(13);
    EXPECT_EQ(real.picture(box, 18, 11), (picture_t{
        "..................",
        "..................",
        "#########....#....",
        "#.......#....#....",
        "#.....#.#....#....",
        "#....##.#....#....",
        "#.#.##..#....#####",
        "#.###...#....#....",
        "#..#....#....#....",
        "#.......#....#....",
        "#########....#....",
    }));
}

TEST(Checkbox, PaddingMovesTheContentAndABorderDoesNot) {
    real_display real;
    styled<u8g2gl_checkbox> box;
    make(box, u8g2_font_6x10_tf, "", false);
    const picture_t plain = real.picture(box, 40, 20);
    box.set_padding(3);
    const picture_t padded = real.picture(box, 40, 20);
    for (size_t y = 0; y < plain.size(); ++y) {
        EXPECT_EQ(padded[y], "..." + plain[y].substr(0, 37));
    }
    box.set_border(1);
    EXPECT_EQ(real.picture(box, 40, 20)[10].substr(1), padded[10].substr(1));
}

TEST(Checkbox, ALongCaptionIsCutOffAtTheElementsEdge) {
    real_display real;
    styled<u8g2gl_checkbox> box;
    make(box, u8g2_font_6x10_tf, "A caption far too long", true);
    for (const std::string& row : real.picture(box, kDisplayWidth, 64)) {
        EXPECT_EQ(row.find('#', 48), std::string::npos);
    }
}

// Every pixel of the box and tick is drawn once, so xor over a lit panel is the
// normal drawing with each pixel swapped, at every size.
TEST(Checkbox, NoPixelOfTheMarkIsDrawnTwice) {
    real_display real;
    for (const uint8_t* font : {u8g2_font_4x6_tf, u8g2_font_5x7_tf, u8g2_font_6x10_tf, u8g2_font_7x13_tf,
                                u8g2_font_helvB12_tf, u8g2_font_helvB24_tf}) {
        styled<u8g2gl_checkbox> box;
        make(box, font, "", true);
        box.set_height(40);
        const picture_t normal = real.picture(box, 48, 40);
        box.set_draw_color(U8G2GL_COLOR_XOR);
        EXPECT_EQ(real.picture(box, 48, 40), normal);
    }
}
