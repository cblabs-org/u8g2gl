/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_choice_controls.cpp
 *
 * Purpose: Holds the radio button, the selector and the list to their
 *          options, their highlight, their two-way binding and what they draw.
 *
 * Description: Compiled against real U8G2, so the expected pictures below are
 *              what a panel shows.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <cstdint>
#include <string>
#include <vector>

#include "binding/u8g2gl_rows.h"
#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_options.h"
#include "core/u8g2gl_tree.h"
#include "input/u8g2gl_input.h"
#include "styled.h"
#include "widgets/list/u8g2gl_list.h"
#include "widgets/list/u8g2gl_row_list.h"
#include "widgets/radio/u8g2gl_radio.h"
#include "widgets/selector/u8g2gl_selector.h"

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

// option
// One option of a text, as a string.
std::string option(const char* options, uint16_t index, size_t size = U8G2GL_OPTION_TEXT_SIZE) {
    char buffer[U8G2GL_OPTION_TEXT_SIZE];
    u8g2gl_options_get(options, index, buffer, size);
    return buffer;
}

// Two elements in one ring, so that a press starts and finishes adjusting.
class two_in_ring {
public:
    two_in_ring(u8g2gl_obj& first, u8g2gl_obj& second) : objs_{&first, &second} {
        desc_.objs = objs_;
        desc_.parents = parents_;
        desc_.obj_count = 2;
        desc_.input = &input_;
        u8g2gl_set_active_screen(&screen_);
    }
    ~two_in_ring() { u8g2gl_set_active_screen(nullptr); }
    two_in_ring(const two_in_ring&) = delete;
    two_in_ring& operator=(const two_in_ring&) = delete;

private:
    u8g2gl_obj* const objs_[2];
    const uint8_t parents_[2] = {U8G2GL_NO_PARENT, U8G2GL_NO_PARENT};
    const u8g2gl_focus_stop ring_[2] = {{nullptr, 0}, {nullptr, 1}};
    const u8g2gl_screen_input input_{ring_, 2, false};
    u8g2gl_screen_desc desc_{};
    u8g2gl_screen screen_{desc_};
};

// A row list over storage of its own, as the generator allocates it.
template <size_t Rows, uint32_t MaxLen>
struct filled_list {
    const u8g2gl_rows_field field{0, MaxLen + 1, 1, U8G2GL_FIELD_STRING};
    const u8g2gl_rows_layout layout{&field, MaxLen + 1, 1};
    uint8_t bytes[Rows * (MaxLen + 1)] = {};
    styled<u8g2gl_row_list> list;

    filled_list() { list.attach_rows(0, u8g2gl_rows(bytes, Rows, &layout)); }

    void fill(const std::vector<const char*>& rows) {
        list.begin();
        for (const char* row : rows) {
            list.add_row(row);
        }
        list.commit();
    }
};

}  // namespace

// --- The options ---

TEST(Options, CountsAndReadsEachOne) {
    EXPECT_EQ(u8g2gl_options_count(nullptr), 0);
    EXPECT_EQ(u8g2gl_options_count(""), 0);
    EXPECT_EQ(u8g2gl_options_count("Off"), 1);
    EXPECT_EQ(u8g2gl_options_count("Off|Low|High"), 3);
    EXPECT_EQ(u8g2gl_options_count("a||b|"), 4);
    EXPECT_EQ(option("Off|Low|High", 0), "Off");
    EXPECT_EQ(option("Off|Low|High", 2), "High");
    EXPECT_EQ(option("a||b|", 1), "");
    EXPECT_EQ(option("a||b|", 3), "");
    EXPECT_EQ(option("Off", 1), "");
    EXPECT_EQ(option(nullptr, 0), "");
}

TEST(Options, ABackslashWritesABarOrItself) {
    const char* const text = R"(a\|b|c\\|d\n|e\)";
    ASSERT_EQ(u8g2gl_options_count(text), 4);
    EXPECT_EQ(option(text, 0), "a|b");
    EXPECT_EQ(option(text, 1), "c\\");
    EXPECT_EQ(option(text, 2), "d\\n");
    EXPECT_EQ(option(text, 3), "e\\");
}

TEST(Options, OneTooLongIsCut) {
    EXPECT_EQ(option("abcdef|g", 0, 4), "abc");
    EXPECT_EQ(option("abcdef|g", 1, 1), "");
}

// --- The radio button ---

TEST(Radio, ExactlyTheOneTheSubjectHoldsIsOn) {
    u8g2gl_subject_int_n<3> mode(1);
    u8g2gl_radio radios[3];
    for (int i = 0; i < 3; ++i) {
        ASSERT_TRUE(radios[i].bind_value(&mode));
        radios[i].set_value(i * 10);  // after the binding, as well as before it
    }
    const auto on = [&radios] {
        return std::string() + (radios[0].is_on() ? '1' : '0') + (radios[1].is_on() ? '1' : '0') +
               (radios[2].is_on() ? '1' : '0');
    };
    EXPECT_EQ(on(), "000");  // 1 is none of them
    mode.set(20);
    EXPECT_EQ(on(), "001");
    EXPECT_TRUE(radios[0].on_press_input());
    EXPECT_EQ(mode.get(), 0);
    EXPECT_EQ(on(), "100");
    EXPECT_FALSE(radios[0].on_press_input());  // already chosen: nothing changed
    EXPECT_EQ(on(), "100");
    mode.set(-1);
    EXPECT_EQ(on(), "000");
}

TEST(Radio, MarksTheFrameOnlyOnAChange) {
    u8g2gl_subject_int_n<1> mode(0);
    u8g2gl_radio radio;
    radio.set_value(2);
    ASSERT_TRUE(radio.bind_value(&mode));
    radio.clear_dirty();
    mode.set(1);
    EXPECT_FALSE(radio.is_dirty());
    mode.set(2);
    EXPECT_TRUE(radio.is_dirty());
    EXPECT_EQ(radio.tick(0), U8G2GL_IDLE);
}

TEST(Radio, IsRoundAtEverySizeAndTheDotShows) {
    real_display display;
    const uint8_t* const fonts[] = {u8g2_font_4x6_tf, u8g2_font_5x8_tf, u8g2_font_6x10_tf, u8g2_font_7x13_tf,
                                    u8g2_font_10x20_tf};
    const int sizes[] = {5, 6, 7, 9, 13};
    u8g2gl_subject_int_n<1> mode(0);
    styled<u8g2gl_radio> radio;
    ASSERT_TRUE(radio.bind_value(&mode));
    radio.set_coords(0, 0, 20, 20);
    for (int i = 0; i < 5; ++i) {
        radio.set_font(fonts[i]);
        picture_t pictures[2];
        for (const bool on : {false, true}) {
            mode.set(on ? 0 : 1);
            // Only the rows and columns the mark is in.
            for (const std::string& row : display.picture(radio, sizes[i], 20)) {
                if (row.find('#') != std::string::npos) {
                    pictures[on ? 1 : 0].push_back(row);
                }
            }
            const picture_t& mark = pictures[on ? 1 : 0];
            ASSERT_EQ(static_cast<int>(mark.size()), sizes[i]);
            for (int y = 0; y < sizes[i]; ++y) {
                EXPECT_EQ(mark[y], mark[sizes[i] - 1 - y]);
                EXPECT_EQ(mark[y], std::string(mark[y].rbegin(), mark[y].rend()));
            }
            EXPECT_EQ(mark[0][0], '.');
        }
        EXPECT_NE(pictures[0], pictures[1]);
    }
}

TEST(Radio, DrawsItsCircleDotAndCaption) {
    real_display display;
    u8g2gl_subject_int_n<1> mode(0);
    styled<u8g2gl_radio> radio;
    ASSERT_TRUE(radio.bind_value(&mode));
    radio.set_font(u8g2_font_6x10_tf);
    radio.set_coords(0, 0, 24, 10);
    radio.set_text("On");
    EXPECT_EQ(text_of(display.picture(radio, 24, 10)), text_of({
        "........................",
        "..###......###..........",
        ".#...#....#...#.........",
        "#.###.#...#...#.#.##....",
        "#.###.#...#...#.##..#...",
        "#.###.#...#...#.#...#...",
        ".#...#....#...#.#...#...",
        "..###......###..#...#...",
        "........................",
        "........................",
    }));
    mode.set(1);
    EXPECT_EQ(text_of(display.picture(radio, 24, 10)), text_of({
        "........................",
        "..###......###..........",
        ".#...#....#...#.........",
        "#.....#...#...#.#.##....",
        "#.....#...#...#.##..#...",
        "#.....#...#...#.#...#...",
        ".#...#....#...#.#...#...",
        "..###......###..#...#...",
        "........................",
        "........................",
    }));
}

// --- What the selector and the list share ---

TEST(Choice, StepsOnlyMoveTheHighlightAndThePressChooses) {
    u8g2gl_subject_int_n<1> mode(0);
    u8g2gl_selector selector;
    u8g2gl_radio other;
    selector.set_options("Off|Low|High");
    ASSERT_TRUE(selector.bind_value(&mode));
    const two_in_ring ring(selector, other);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    ASSERT_TRUE(selector.is_adjusting());
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    EXPECT_EQ(mode.get(), 0);
    EXPECT_EQ(selector.get_value(), 0);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    EXPECT_FALSE(selector.is_adjusting());
    EXPECT_EQ(mode.get(), 2);
    EXPECT_EQ(selector.get_value(), 2);
}

TEST(Choice, ALongPressPutsTheHighlightBack) {
    real_display display;
    styled<u8g2gl_selector> selector;
    u8g2gl_radio other;
    selector.set_font(u8g2_font_6x10_tf);
    selector.set_coords(0, 0, 60, 12);
    selector.set_options("Off|Low|High");
    selector.set_value(1);
    const two_in_ring ring(selector, other);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    const picture_t before = display.picture(selector, 60, 12);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    EXPECT_NE(display.picture(selector, 60, 12), before);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_LONG_PRESS);
    EXPECT_FALSE(selector.is_adjusting());
    EXPECT_EQ(selector.get_value(), 1);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    EXPECT_EQ(display.picture(selector, 60, 12), before);
}

TEST(Choice, TheEndsStopOrLeadRound) {
    u8g2gl_list list;
    list.set_options("a|b|c");
    const auto choose = [&list](u8g2gl_adjust_t step, int times) {
        for (int i = 0; i < times; ++i) {
            EXPECT_FALSE(list.on_adjust_input(step));
        }
        list.on_adjust_input(U8G2GL_ADJUST_FINISH);
        return list.get_value();
    };
    EXPECT_EQ(choose(U8G2GL_ADJUST_DOWN, 1), 0);
    EXPECT_EQ(choose(U8G2GL_ADJUST_UP, 5), 2);
    list.set_cycle(true);
    EXPECT_EQ(choose(U8G2GL_ADJUST_UP, 1), 0);
    EXPECT_EQ(choose(U8G2GL_ADJUST_DOWN, 1), 2);
}

TEST(Choice, FinishReportsAChangeOnlyWhenThereIsOne) {
    u8g2gl_list list;
    EXPECT_FALSE(list.on_adjust_input(U8G2GL_ADJUST_FINISH));  // no options
    list.set_options("a|b|c");
    EXPECT_FALSE(list.on_adjust_input(U8G2GL_ADJUST_FINISH));
    list.on_adjust_input(U8G2GL_ADJUST_UP);
    EXPECT_TRUE(list.on_adjust_input(U8G2GL_ADJUST_FINISH));
    EXPECT_EQ(list.get_value(), 1);
}

TEST(Choice, AValueOutsideIsShownAtTheNearestAndWrittenOnlyWhenChosen) {
    u8g2gl_subject_int_n<1> mode(9);
    u8g2gl_list list;
    list.set_options("a|b|c");
    ASSERT_TRUE(list.bind_value(&mode));
    EXPECT_EQ(mode.get(), 9);
    EXPECT_TRUE(list.on_adjust_input(U8G2GL_ADJUST_FINISH));
    EXPECT_EQ(mode.get(), 2);
}

TEST(Choice, AValueChangedByTheSketchMovesTheHighlight) {
    u8g2gl_subject_int_n<1> mode(0);
    u8g2gl_list list;
    list.set_options("a|b|c");
    ASSERT_TRUE(list.bind_value(&mode));
    list.on_adjust_input(U8G2GL_ADJUST_UP);
    mode.set(2);
    EXPECT_FALSE(list.on_adjust_input(U8G2GL_ADJUST_FINISH));
    EXPECT_EQ(mode.get(), 2);
}

// --- The list ---

TEST(List, EveryRowCanBeReachedAndIsInView) {
    real_display display;
    for (const int rows : {1, 4, 50}) {
        std::string options = "0";
        for (int i = 1; i < rows; ++i) {
            options += "|" + std::to_string(i);
        }
        styled<u8g2gl_list> list;
        list.set_font(u8g2_font_6x10_tf);
        list.set_coords(0, 0, 60, 50);
        list.set_options(options.c_str());
        EXPECT_EQ(list.get_option_count(), rows);
        const alone_in_focus focus(list, nullptr);
        EXPECT_TRUE(list.is_adjusting());  // alone on its screen, it scrolls at once
        for (int i = 0; i < rows; ++i) {
            // The filled row starts a solid run in the first column.
            const picture_t picture = display.picture(list, 60, 50);
            int lit = 0;
            for (const std::string& row : picture) {
                lit += row[0] == '#' ? 1 : 0;
            }
            EXPECT_GE(lit, 10) << i << " of " << rows;
            u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
        }
        u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
        EXPECT_EQ(list.get_value(), rows - 1);
        EXPECT_TRUE(list.is_adjusting());
    }
}

TEST(RowList, HoldsItsRowsAndRefusesMore) {
    filled_list<3, 4> made;
    EXPECT_EQ(made.list.get_option_count(), 0);
    made.list.begin();
    EXPECT_TRUE(made.list.add_row("one"));
    EXPECT_TRUE(made.list.add_row("second"));  // cut to four
    EXPECT_TRUE(made.list.add_row(nullptr));
    EXPECT_FALSE(made.list.add_row("four"));
    EXPECT_EQ(made.list.get_option_count(), 0);
    made.list.commit();
    EXPECT_EQ(made.list.get_option_count(), 3);
    EXPECT_STREQ(reinterpret_cast<const char*>(made.bytes) + 5, "seco");
}

TEST(RowList, IsAPlainListWithoutStorage) {
    u8g2gl_row_list list;
    list.set_options("a|b");
    EXPECT_EQ(list.get_option_count(), 2);
    EXPECT_FALSE(list.add_row("c"));
}

TEST(RowList, FewerRowsMoveTheHighlightToTheLastAndLeaveTheValue) {
    filled_list<5, 4> made;
    made.fill({"a", "b", "c", "d", "e"});
    made.list.set_value(1);
    for (int i = 0; i < 3; ++i) {
        made.list.on_adjust_input(U8G2GL_ADJUST_UP);
    }
    made.fill({"a", "b", "c"});
    EXPECT_EQ(made.list.get_value(), 1);
    made.fill({"a", "b", "c", "d", "e"});  // the highlight does not jump back
    EXPECT_TRUE(made.list.on_adjust_input(U8G2GL_ADJUST_FINISH));
    EXPECT_EQ(made.list.get_value(), 2);
    made.fill({});
    EXPECT_EQ(made.list.get_value(), 2);
    EXPECT_FALSE(made.list.on_adjust_input(U8G2GL_ADJUST_FINISH));
}

// --- What the selector and the list draw ---

TEST(Selector, ItsThreeLooksDiffer) {
    real_display display;
    styled<u8g2gl_selector> selector;
    selector.set_coords(0, 0, 40, 10);
    selector.set_font(u8g2_font_6x10_tf);
    selector.set_options("Off|Low|On");
    selector.set_value(1);
    EXPECT_EQ(text_of(display.picture(selector, 40, 10)), text_of({
        "........................................",
        "...........#............................",
        "...........#............................",
        "...........#......###..#...#............",
        "...........#.....#...#.#...#............",
        "...........#.....#...#.#.#.#............",
        "...........#.....#...#.#.#.#............",
        "...........#####..###...#.#.............",
        "........................................",
        "........................................",
    }));
    const alone_in_focus focus(selector, nullptr);
    EXPECT_EQ(text_of(display.picture(selector, 40, 10)), text_of({
        "########################################",
        "###.#######.########################.###",
        "##..#######.########################..##",
        "#...#######.######...##.###.########...#",
        "....#######.#####.###.#.###.########....",
        "#...#######.#####.###.#.#.#.########...#",
        "##..#######.#####.###.#.#.#.########..##",
        "###.#######.....##...###.#.#########.###",
        "########################################",
        "########################################",
    }));
    u8g2gl_get_active_screen()->adjusting = false;
    EXPECT_EQ(text_of(display.picture(selector, 40, 10)), text_of({
        "########################################",
        "###.#######.########################.###",
        "##..#######.########################..##",
        "#.#.#######.######...##.###.########.#.#",
        ".##.#######.#####.###.#.###.########.##.",
        "#.#.#######.#####.###.#.#.#.########.#.#",
        "##..#######.#####.###.#.#.#.########..##",
        "###.#######.....##...###.#.#########.###",
        "########################################",
        "########################################",
    }));
}

TEST(Selector, AnArrowThatLeadsNowhereIsLeftOut) {
    real_display display;
    styled<u8g2gl_selector> selector;
    selector.set_coords(0, 0, 40, 10);
    selector.set_font(u8g2_font_6x10_tf);
    selector.set_options("Off|Low");
    const alone_in_focus focus(selector, nullptr);
    const auto arrows = [&display, &selector] {
        const picture_t rows = display.picture(selector, 40, 10);
        return std::string(rows[4][3] == '.' ? "<" : "-") + (rows[4][36] == '.' ? ">" : "-");
    };
    EXPECT_EQ(arrows(), "->");
    selector.set_value(1);
    EXPECT_EQ(arrows(), "<-");
    selector.set_cycle(true);
    EXPECT_EQ(arrows(), "<>");
    selector.set_options("Off");
    EXPECT_EQ(arrows(), "--");
}

TEST(List, ItsThreeLooksDiffer) {
    real_display display;
    styled<u8g2gl_list> list;
    list.set_coords(0, 0, 40, 24);
    list.set_font(u8g2_font_6x10_tf);
    list.set_options("Clock|A long name|Setup");
    list.set_value(1);
    EXPECT_EQ(text_of(display.picture(list, 40, 24)), text_of({
        ".....................................###",
        ".....................................###",
        "...###...##...............#..........###",
        "..#...#...#...............#..........###",
        "..#.......#....###...###..#...#......###",
        "..#.......#...#...#.#...#.#..#.......###",
        "..#.......#...#...#.#.....###........###",
        "..#...#...#...#...#.#...#.#..#.......###",
        "...###...###...###...###..#...#......###",
        ".....................................###",
        ".....................................###",
        ".....................................###",
        "####################################.###",
        "#..................................#.###",
        "#...#..........##..................#.###",
        "#..#.#..........#..................#.###",
        "#.#...#.........#....###..#.##...###..#.",
        "#.#...#.........#...#...#.##..#.#.....#.",
        "#.#####.........#...#...#.#...#.#.....#.",
        "#.#...#.........#...#...#.#...#..###..#.",
        "#.#...#........###...###..#...#.......#.",
        "#...............................#.....#.",
        "#................................###..#.",
        "####################################..#.",
    }));
    const alone_in_focus focus(list, nullptr);
    EXPECT_EQ(text_of(display.picture(list, 40, 24)), text_of({
        ".....................................###",
        ".....................................###",
        "...###...##...............#..........###",
        "..#...#...#...............#..........###",
        "..#.......#....###...###..#...#......###",
        "..#.......#...#...#.#...#.#..#.......###",
        "..#.......#...#...#.#.....###........###",
        "..#...#...#...#...#.#...#.#..#.......###",
        "...###...###...###...###..#...#......###",
        ".....................................###",
        ".....................................###",
        ".....................................###",
        "####################################.###",
        "####################################.###",
        "####.##########..###################.###",
        "###.#.##########.###################.###",
        "##.###.#########.####...##.#..###.....#.",
        "##.###.#########.###.###.#..##.#.###..#.",
        "##.....#########.###.###.#.###.#.###..#.",
        "##.###.#########.###.###.#.###.##.....#.",
        "##.###.########...###...##.###.#####..#.",
        "################################.###..#.",
        "#################################.....#.",
        "####################################..#.",
    }));
    u8g2gl_get_active_screen()->adjusting = false;
    EXPECT_EQ(text_of(display.picture(list, 40, 24)), text_of({
        "#####################################...",
        "#####################################...",
        "###...###..###############.##########...",
        "##.###.###.###############.##########...",
        "##.#######.####...###...##.###.######...",
        "##.#######.###.###.#.###.#.##.#######...",
        "##.#######.###.###.#.#####...########...",
        "##.###.###.###.###.#.###.#.##.#######...",
        "###...###...###...###...##.###.######...",
        "#####################################...",
        "#####################################...",
        "#####################################...",
        "....................................#...",
        ".##################################.#...",
        ".###.##########..##################.#...",
        ".##.#.##########.##################.#...",
        ".#.###.#########.####...##.#..###...##.#",
        ".#.###.#########.###.###.#..##.#.#####.#",
        ".#.....#########.###.###.#.###.#.#####.#",
        ".#.###.#########.###.###.#.###.##...##.#",
        ".#.###.########...###...##.###.#######.#",
        ".###############################.#####.#",
        ".################################...##.#",
        "....................................##.#",
    }));
}

TEST(List, ScrollsOnlyAsFarAsItMustAndTheBarFollows) {
    real_display display;
    styled<u8g2gl_list> list;
    list.set_coords(0, 0, 40, 24);
    list.set_font(u8g2_font_6x10_tf);
    list.set_options("a|b|c|d");
    // The row of the frame's top left corner, and the thumb's first row.
    const auto places = [&display, &list](int value) {
        list.set_value(value);
        const picture_t rows = display.picture(list, 40, 24);
        int frame = -1;
        int thumb = -1;
        for (int y = 23; y >= 0; --y) {
            frame = rows[y].substr(0, 2) == "##" ? y : frame;
            thumb = rows[y].substr(37) == "###" ? y : thumb;
        }
        return std::to_string(frame / 11) + " " + std::to_string(thumb);
    };
    EXPECT_EQ(places(0), "0 0");
    EXPECT_EQ(places(1), "1 0");   // still in view: nothing scrolls
    EXPECT_EQ(places(3), "1 12");  // two on, with the last at the bottom
    EXPECT_EQ(places(2), "0 12");
    EXPECT_EQ(places(1), "0 6");
}
