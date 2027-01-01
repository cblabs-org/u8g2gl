/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_range_controls.cpp
 *
 * Purpose: Holds the slider and the number stepper to their range, their
 *          two-way binding and what they draw, in each of their three looks.
 *
 * Description: Compiled against real U8G2, so the expected pictures below are
 *              what a panel shows.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <cstdint>
#include <string>
#include <utility>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_range.h"
#include "core/u8g2gl_tree.h"
#include "input/u8g2gl_input.h"
#include "styled.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/slider/u8g2gl_slider.h"
#include "widgets/spinbox/u8g2gl_spinbox.h"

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

// text_of
// A picture as one string, a row to a line, so a failure shows it.
std::string text_of(const picture_t& rows) {
    std::string text = "\n";
    for (const std::string& row : rows) {
        text += row + "\n";
    }
    return text;
}

// lit_columns
// The first and last column with a lit pixel in one row, or {-1, -1}.
std::pair<int, int> lit_columns(const std::string& row) {
    const size_t first = row.find('#');
    return first == std::string::npos ? std::pair<int, int>{-1, -1}
                                      : std::pair<int, int>{static_cast<int>(first), static_cast<int>(row.rfind('#'))};
}

}  // namespace

// --- The range ---

TEST(Range, EqualRangesAreOneConstant) {
    EXPECT_EQ((&u8g2gl_range_of<0, 10>::value), (&u8g2gl_range_of<0, 10, 1>::value));
    u8g2gl_slider slider;
    EXPECT_EQ(slider.get_range().min_value, 0);
    EXPECT_EQ(slider.get_range().max_value, 100);
    EXPECT_EQ(slider.get_range().step, 1);
}

TEST(Range, StepsCountFromTheLowestAndTheLastMayBeShort) {
    const u8g2gl_range& range = u8g2gl_range_of<-5, 5, 4>::value;
    const int32_t up[] = {-5, -1, 3, 5, 5};
    for (int i = 0; i < 4; ++i) {
        EXPECT_EQ(u8g2gl_range_step(range, up[i], true), up[i + 1]);
    }
    const int32_t down[] = {5, 3, -1, -5, -5};
    for (int i = 0; i < 4; ++i) {
        EXPECT_EQ(u8g2gl_range_step(range, down[i], false), down[i + 1]);
    }
    EXPECT_EQ(u8g2gl_range_step(range, 1, true), 3);     // between two steps
    EXPECT_EQ(u8g2gl_range_step(range, 1, false), -1);
    EXPECT_EQ(u8g2gl_range_step(range, 90, false), 3);   // outside: from the end it is shown at
    EXPECT_EQ(u8g2gl_range_step(range, 90, true), 5);
    EXPECT_EQ(u8g2gl_range_step(range, -90, false), -5);
}

TEST(Range, TheWidestRangeDoesNotWrap) {
    const u8g2gl_range& all = u8g2gl_range_of<INT32_MIN, INT32_MAX, INT32_MAX>::value;
    EXPECT_EQ(u8g2gl_range_step(all, INT32_MIN, true), -1);
    EXPECT_EQ(u8g2gl_range_step(all, -1, true), INT32_MAX - 1);
    EXPECT_EQ(u8g2gl_range_step(all, INT32_MAX - 1, true), INT32_MAX);
    EXPECT_EQ(u8g2gl_range_step(all, INT32_MAX, true), INT32_MAX);
    EXPECT_EQ(u8g2gl_range_step(all, INT32_MAX, false), INT32_MAX - 1);
    EXPECT_EQ(u8g2gl_range_step(all, INT32_MIN, false), INT32_MIN);
    EXPECT_EQ(u8g2gl_range_step((u8g2gl_range_of<INT32_MIN, INT32_MAX>::value), INT32_MAX - 1, true), INT32_MAX);
}

TEST(Range, ARangeThatHoldsNothingStaysAtItsLowest) {
    EXPECT_EQ(u8g2gl_range_step((u8g2gl_range_of<5, 5>::value), 5, true), 5);
    EXPECT_EQ(u8g2gl_range_step((u8g2gl_range_of<9, 5>::value), 7, true), 9);
    EXPECT_EQ(u8g2gl_range_step((u8g2gl_range_of<0, 5, 0>::value), 3, true), 3);
}

// --- What both controls share ---

TEST(RangeControl, AValueOutsideIsShownAtTheEndAndNotWrittenBack) {
    u8g2gl_subject_int_n<2> level(150);
    u8g2gl_slider slider;
    ASSERT_TRUE(slider.bind_value(&level));
    EXPECT_EQ(slider.get_value(), 100);
    EXPECT_EQ(level.get(), 150);
    const alone_in_focus focus(slider, nullptr);
    EXPECT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT));  // lands on the end, and writes it
    EXPECT_EQ(level.get(), 100);
    level.set(-3);
    EXPECT_EQ(slider.get_value(), 0);
    slider.set_range(u8g2gl_range_of<-10, 10>::value);
    EXPECT_EQ(slider.get_value(), -3);
}

TEST(RangeControl, EachStepWritesTheSubjectAndEverythingBoundToIt) {
    u8g2gl_subject_int_n<2> level(8);
    u8g2gl_slider slider;
    u8g2gl_spinbox number;
    slider.set_range(u8g2gl_range_of<0, 10>::value);
    ASSERT_TRUE(slider.bind_value(&level));
    ASSERT_TRUE(number.bind_value(&level));
    const alone_in_focus focus(slider, nullptr);
    EXPECT_TRUE(slider.is_adjusting());  // the only control on its screen
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    EXPECT_EQ(level.get(), 9);
    EXPECT_EQ(number.get_value(), 9);
    u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW);
    u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW);
    EXPECT_EQ(level.get(), 10);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PREV);
    EXPECT_EQ(level.get(), 9);
    EXPECT_FALSE(slider.on_adjust_input(U8G2GL_ADJUST_FINISH));
    EXPECT_EQ(level.get(), 9);
}

TEST(RangeControl, MarksTheFrameOnlyOnAChange) {
    u8g2gl_spinbox number;
    EXPECT_EQ(number.tick(0), U8G2GL_IDLE);
    number.clear_dirty();
    number.set_value(0);
    number.set_decimals(0);
    EXPECT_FALSE(number.is_dirty());
    number.set_value(4);
    EXPECT_TRUE(number.is_dirty());
}

// --- The slider's drawing ---

TEST(Slider, EveryValueHasItsOwnPlaceAndTheEndsTouch) {
    real_display display;
    styled<u8g2gl_slider> slider;
    slider.set_coords(0, 0, 40, 8);
    slider.set_range(u8g2gl_range_of<0, 35>::value);  // as many steps as the thumb has places
    for (const bool upright : {false, true}) {
        slider.set_orientation(upright ? U8G2GL_ORIENTATION_VERTICAL : U8G2GL_ORIENTATION_HORIZONTAL);
        slider.set_coords(0, 0, upright ? 8 : 40, upright ? 40 : 8);
        for (int value = 0; value <= 35; ++value) {
            slider.set_value(value);
            const picture_t rows = display.picture(slider, 48, 48);
            if (upright) {
                // The thumb alone reaches the left edge.
                int first = -1;
                int last = -1;
                for (int y = 0; y < 48; ++y) {
                    if (rows[y][0] == '#') {
                        first = first < 0 ? y : first;
                        last = y;
                    }
                }
                EXPECT_EQ(first, 35 - value);
                EXPECT_EQ(last, 39 - value);
            } else {
                EXPECT_EQ(lit_columns(rows[0]), (std::pair<int, int>{value, value + 4}));
            }
        }
    }
}

TEST(Slider, TheWidestRangeDrawsBothEndsAndTheMiddle) {
    real_display display;
    styled<u8g2gl_slider> slider;
    slider.set_coords(0, 0, 41, 8);
    slider.set_range(u8g2gl_range_of<INT32_MIN, INT32_MAX>::value);
    const std::pair<int32_t, int> cases[] = {{INT32_MIN, 0}, {0, 18}, {INT32_MAX, 36}};
    for (const auto& [value, left] : cases) {
        slider.set_value(value);
        EXPECT_EQ(lit_columns(display.picture(slider, 48, 8)[0]).first, left);
    }
}

TEST(Slider, ItsThreeLooksDiffer) {
    real_display display;
    styled<u8g2gl_slider> slider;
    slider.set_coords(0, 0, 40, 8);
    slider.set_value(50);
    const picture_t plain = display.picture(slider, 40, 8);
    picture_t adjusting;
    picture_t focused;
    {
        const alone_in_focus focus(slider, nullptr);
        adjusting = display.picture(slider, 40, 8);
        u8g2gl_get_active_screen()->adjusting = false;
        focused = display.picture(slider, 40, 8);
    }
    EXPECT_EQ(text_of(plain), text_of({
        "..................#####.................",
        "..................#...#.................",
        "###################...#.................",
        "###################...##################",
        "###################...##################",
        "###################...#.................",
        "..................#...#.................",
        "..................#####.................",
    }));
    EXPECT_EQ(text_of(focused), text_of({
        "########################################",
        "###################...##################",
        "..................#.#.##################",
        "..................#.#.#.................",
        "..................#.#.#.................",
        "..................#.#.##################",
        "###################...##################",
        "########################################",
    }));
    EXPECT_EQ(text_of(adjusting), text_of({
        "########################################",
        "###################...##################",
        "..................#...##################",
        "..................#...#.................",
        "..................#...#.................",
        "..................#...##################",
        "###################...##################",
        "########################################",
    }));
}

TEST(Slider, AFilledThumbKeepsAnEdgeAtBothEnds) {
    real_display display;
    styled<u8g2gl_slider> slider;
    slider.set_coords(0, 0, 40, 8);
    const alone_in_focus focus(slider, nullptr);
    for (const int value : {0, 100}) {
        slider.set_value(value);
        const picture_t rows = display.picture(slider, 40, 8);
        const std::size_t thumb = value == 0 ? 0 : 35;
        EXPECT_EQ(rows[2].substr(thumb, 5), "#...#") << value;
        EXPECT_EQ(rows[0], std::string(40, '#')) << value;
        EXPECT_EQ(rows[7], std::string(40, '#')) << value;
    }
}

TEST(Slider, AThumbTooSmallToShrinkStaysHollowUntilAdjusted) {
    real_display display;
    styled<u8g2gl_slider> slider;
    slider.set_coords(0, 0, 40, 5);
    slider.set_value(100);
    const alone_in_focus focus(slider, nullptr);
    EXPECT_EQ(display.picture(slider, 40, 5)[1].substr(37), "...");
    u8g2gl_get_active_screen()->adjusting = false;
    EXPECT_EQ(display.picture(slider, 40, 5)[1].substr(37), ".#.");
}

// --- The number stepper's drawing ---

TEST(Spinbox, ItsThreeLooksDiffer) {
    real_display display;
    styled<u8g2gl_spinbox> number;
    number.set_coords(0, 0, 60, 12);
    number.set_font(u8g2_font_6x10_tf);
    number.set_value(215);
    number.set_range(u8g2gl_range_of<0, 300>::value);
    number.set_decimals(1);
    number.set_format("%dC");
    const picture_t plain = display.picture(number, 60, 12);
    const alone_in_focus focus(number, nullptr);
    const picture_t adjusting = display.picture(number, 60, 12);
    u8g2gl_get_active_screen()->adjusting = false;
    const picture_t focused = display.picture(number, 60, 12);
    EXPECT_EQ(text_of(plain), text_of({
        "............................................................",
        "............................................................",
        "................###....#.........#####..###.................",
        "...............#...#..##.........#.....#...#................",
        "...................#.#.#.........#.##..#....................",
        ".................##....#.........##..#.#....................",
        "................#......#.............#.#....................",
        "...............#.......#.....#...#...#.#...#................",
        "...............#####.#####..###...###...###.................",
        ".............................#..............................",
        "............................................................",
        "............................................................",
    }));
    EXPECT_EQ(text_of(focused), text_of({
        "############################################################",
        "############################################################",
        "###.############...####.#########.....##...#############.###",
        "##..###########.###.##..#########.#####.###.############..##",
        "#.#.###############.#.#.#########.#..##.################.#.#",
        ".##.#############..####.#########..##.#.################.##.",
        "#.#.############.######.#############.#.################.#.#",
        "##..###########.#######.#####.###.###.#.###.############..##",
        "###.###########.....#.....##...###...###...#############.###",
        "#############################.##############################",
        "############################################################",
        "############################################################",
    }));
    EXPECT_EQ(text_of(adjusting), text_of({
        "############################################################",
        "############################################################",
        "###.############...####.#########.....##...#############.###",
        "##..###########.###.##..#########.#####.###.############..##",
        "#...###############.#.#.#########.#..##.################...#",
        "....#############..####.#########..##.#.################....",
        "#...############.######.#############.#.################...#",
        "##..###########.#######.#####.###.###.#.###.############..##",
        "###.###########.....#.....##...###...###...#############.###",
        "#############################.##############################",
        "############################################################",
        "############################################################",
    }));
}

TEST(Spinbox, WritesTheNumberAsItsFormatSays) {
    // Each is compared with a label of the text expected, in the same box.
    struct {
        const char* format;
        uint8_t decimals;
        int32_t value;
        const char* text;
    } const cases[] = {
        {nullptr, 0, 42, "42"},
        {"%d", 0, -7, "-7"},
        {"%d", 1, 215, "21.5"},
        {"%d", 1, 5, "0.5"},
        {"%d", 1, -5, "-0.5"},
        {"%d", 9, INT32_MIN, "-2.147483648"},
        {"%d", 0, INT32_MIN, "-2147483648"},
        {"%d", 0, INT32_MAX, "2147483647"},
        {"%d%%", 0, 50, "50%"},
        {"%+d dB", 0, 6, "+6 dB"},
        {"%+d", 0, -6, "-6"},
        {"%+d", 0, 0, "+0"},
        {"%03d", 0, 7, "007"},
        {"%04d", 0, -7, "-007"},
        {"%+05d", 1, 75, "+07.5"},
        {"%4d|", 0, -7, "  -7|"},
        {"%i s", 0, 3, "3 s"},
    };
    real_display display;
    for (const auto& c : cases) {
        styled<u8g2gl_spinbox> number;
        number.set_coords(0, 0, 120, 12);
        number.set_font(u8g2_font_6x10_tf);
        number.set_range(u8g2gl_range_of<INT32_MIN, INT32_MAX>::value);
        number.set_format(c.format);
        number.set_decimals(c.decimals);
        number.set_value(c.value);
        styled<u8g2gl_label> label;
        label.set_coords(0, 0, 120, 12);
        label.set_font(u8g2_font_6x10_tf);
        label.set_align(U8G2GL_ALIGN_CENTER);
        label.set_text(c.text);
        EXPECT_EQ(text_of(display.picture(number, 120, 12)), text_of(display.picture(label, 120, 12)))
            << (c.format != nullptr ? c.format : "no format") << " of " << c.value;
    }
}

TEST(Spinbox, AFormatTooLongIsCutAndNeverOverruns) {
    real_display display;
    styled<u8g2gl_spinbox> number;
    number.set_coords(0, 0, 120, 12);
    number.set_font(u8g2_font_6x10_tf);
    for (const char* format : {"%250d", "%0255d", "a very long text before the number: %d", "%", "%0", ""}) {
        number.set_format(format);
        display.picture(number, 120, 12);  // the address checks see an overrun
    }
}

TEST(Spinbox, AnArrowIsLeftOutAtItsEndOfTheRange) {
    real_display display;
    styled<u8g2gl_spinbox> number;
    number.set_coords(0, 0, 60, 12);
    number.set_font(u8g2_font_6x10_tf);
    const u8g2gl_style framed = u8g2gl_style().with_border(0);  // a focus look that is not inverted
    const alone_in_focus focus(number, &framed);
    const auto arrows = [&](int32_t value) {
        number.set_value(value);
        const std::string row = display.picture(number, 60, 12)[5];  // the row of the points
        return std::pair<bool, bool>{row.front() == '#', row.back() == '#'};
    };
    EXPECT_EQ(arrows(0), (std::pair<bool, bool>{false, true}));
    EXPECT_EQ(arrows(50), (std::pair<bool, bool>{true, true}));
    EXPECT_EQ(arrows(100), (std::pair<bool, bool>{true, false}));
    number.set_disabled(true);
    EXPECT_EQ(arrows(50), (std::pair<bool, bool>{false, false}));
}
