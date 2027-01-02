/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_status_icons.cpp
 *
 * Purpose: Holds the battery and the signal to every look at every recommended
 *          size, to the values at which a look changes, and to sending no frame
 *          for a reading that changes nothing.
 *
 * Description: Compiled against real U8G2. The looks are kept as text in
 *              status_icons/pictures.txt; run this test with
 *              U8G2GL_WRITE_PICTURES=1 to write them again, then read the change.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_range.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"
#include "widgets/battery/u8g2gl_battery.h"
#include "widgets/signal/u8g2gl_signal.h"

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

struct size {
    int w;
    int h;
};

// battery_picture
// A battery alone at the top left of the display.
picture_t battery_picture(size s, int level, bool charging = false,
                          u8g2gl_orientation_t orientation = U8G2GL_ORIENTATION_HORIZONTAL) {
    real_display display;
    u8g2gl_battery battery;
    battery.set_coords(0, 0, static_cast<int16_t>(s.w), static_cast<int16_t>(s.h));
    battery.set_orientation(orientation);
    battery.set_charging(charging);
    battery.set_value(level);
    return display.picture(battery, s.w, s.h);
}

// signal_picture
// A signal of a range of 1 to 4, so that the value is the level.
picture_t signal_picture(const u8g2gl_signal_type& type, size s, int level) {
    real_display display;
    u8g2gl_signal signal;
    signal.set_coords(0, 0, static_cast<int16_t>(s.w), static_cast<int16_t>(s.h));
    signal.set_type(type);
    signal.set_range(u8g2gl_range_of<1, 4>::value);
    signal.set_value(level < 0 ? U8G2GL_NO_READING : level);
    return display.picture(signal, s.w, s.h);
}

// all_pictures
// Every look, each under a line that names it.
std::string all_pictures() {
    std::ostringstream out;
    const auto add = [&](const std::string& name, size s, const picture_t& picture) {
        out << name << " " << s.w << "x" << s.h << text_of(picture) << "\n";
    };
    for (const size s : {size{12, 7}, size{16, 9}, size{24, 14}, size{7, 12}, size{9, 16}}) {
        const auto way = s.w > s.h ? U8G2GL_ORIENTATION_HORIZONTAL : U8G2GL_ORIENTATION_VERTICAL;
        for (const int level : {-1, 0, 10, 20, 35, 60, 90, 100}) {
            add("battery " + std::to_string(level), s, battery_picture(s, level, false, way));
            add("battery " + std::to_string(level) + " charging", s, battery_picture(s, level, true, way));
        }
    }
    for (const int level : {-1, 0, 1, 2, 3, 4}) {
        for (const size s : {size{12, 9}, size{16, 12}, size{24, 17}}) {
            add("wifi " + std::to_string(level), s, signal_picture(u8g2gl_signal_wifi, s, level));
        }
        for (const size s : {size{12, 8}, size{16, 10}, size{24, 14}}) {
            add("bars " + std::to_string(level), s, signal_picture(u8g2gl_signal_bars, s, level));
        }
    }
    return out.str();
}

// lit_in_middle_row
// How many pixels are lit in a lying battery's middle row, its frame and
// contact included.
int lit_in_middle_row(const picture_t& picture) {
    int lit = 0;
    for (const char pixel : picture[picture.size() / 2]) {
        lit += pixel == '#' ? 1 : 0;
    }
    return lit;
}

// level_for
// The level a value gives in the range it starts with, -90 to -50.
int level_for(int32_t value) {
    u8g2gl_signal signal;
    signal.set_value(value);
    return signal.get_level();
}

// draws_once
// Whether an xor draw colour lights the same pixels as an ordinary one, which
// it does only if none is drawn twice.
template <class T>
bool draws_once(styled<T>& obj, int w, int h) {
    real_display display;
    obj.set_draw_color(U8G2GL_COLOR_1);
    const picture_t normal = display.picture(obj, w, h);
    obj.set_draw_color(U8G2GL_COLOR_XOR);
    return normal == display.picture(obj, w, h);
}

}  // namespace

// --- Every look ---

TEST(StatusIcons, EveryLookIsAsItWasAgreed) {
    const std::string path = U8G2GL_STATUS_ICON_PICTURES;
    const std::string drawn = all_pictures();
    if (std::getenv("U8G2GL_WRITE_PICTURES") != nullptr) {
        std::ofstream(path) << drawn;
    }
    std::ifstream file(path);
    std::stringstream expected;
    expected << file.rdbuf();
    EXPECT_EQ(drawn, expected.str());
}

// --- The battery ---

TEST(Battery, StartsUnknownAndLowFromTwenty) {
    const u8g2gl_battery battery;
    EXPECT_EQ(battery.get_value(), -1);
    EXPECT_EQ(battery.get_low_value(), 20);
    EXPECT_FALSE(battery.get_charging());
    EXPECT_EQ(battery.get_orientation(), U8G2GL_ORIENTATION_HORIZONTAL);
}

TEST(Battery, BelowZeroIsUnknownAndAboveAHundredIsFull) {
    u8g2gl_battery battery;
    battery.set_value(101);
    EXPECT_EQ(battery.get_value(), 100);
    battery.set_value(std::numeric_limits<int32_t>::max());
    EXPECT_EQ(battery.get_value(), 100);
    battery.set_value(-1);
    EXPECT_EQ(battery.get_value(), -1);
    battery.set_value(0);
    EXPECT_EQ(battery.get_value(), 0);
    battery.set_value(U8G2GL_NO_READING);
    EXPECT_EQ(battery.get_value(), -1);
}

TEST(Battery, OnlyEmptyLooksEmptyAndOnlyFullLooksFull) {
    for (const size s : {size{12, 7}, size{16, 9}, size{24, 14}, size{60, 24}}) {
        // Both are charging or both low, so only the level differs.
        EXPECT_NE(battery_picture(s, 0), battery_picture(s, 1)) << s.w;
        EXPECT_NE(battery_picture(s, 99), battery_picture(s, 100)) << s.w;
    }
}

TEST(Battery, NeverShrinksAsTheLevelRises) {
    for (const size s : {size{12, 7}, size{16, 9}, size{24, 14}}) {
        int before = 0;
        for (int level = 21; level <= 100; ++level) {
            const int lit = lit_in_middle_row(battery_picture(s, level));
            EXPECT_GE(lit, before) << s.w << " at " << level;
            before = lit;
        }
    }
}

TEST(Battery, LowIsAtTheSetLevelAndNotAboveIt) {
    u8g2gl_battery battery;
    battery.set_coords(0, 0, 24, 14);
    real_display display;
    battery.set_value(50);
    const picture_t plain = display.picture(battery, 24, 14);
    battery.set_low_value(49);
    EXPECT_EQ(display.picture(battery, 24, 14), plain);
    battery.set_low_value(50);
    EXPECT_NE(display.picture(battery, 24, 14), plain);
    battery.set_low_value(-5);
    EXPECT_EQ(battery.get_low_value(), 0);
    battery.set_low_value(300);
    EXPECT_EQ(battery.get_low_value(), 100);
}

TEST(Battery, AReadingThatChangesNothingSendsNoFrame) {
    u8g2gl_battery battery;
    battery.set_coords(0, 0, 16, 9);
    real_display display;
    battery.set_value(50);
    picture_t before = display.picture(battery, 16, 9);
    int frames = 0;
    for (int level = 51; level <= 100; ++level) {
        battery.clear_dirty();
        battery.set_value(level);
        const bool dirty = battery.is_dirty();
        const picture_t now = display.picture(battery, 16, 9);
        EXPECT_EQ(dirty, now != before) << level;
        frames += dirty ? 1 : 0;
        before = now;
    }
    EXPECT_GT(frames, 3);
    EXPECT_LT(frames, 10);
}

TEST(Battery, FollowsItsTwoSubjects) {
    u8g2gl_subject_int_n<1> level(80);
    u8g2gl_subject_bool_n<1> plugged(true);
    u8g2gl_battery battery;
    ASSERT_TRUE(battery.bind_value(&level));
    ASSERT_TRUE(battery.bind_charging(&plugged));
    EXPECT_EQ(battery.get_value(), 80);
    EXPECT_TRUE(battery.get_charging());
    level.set(-1);
    plugged.set(false);
    EXPECT_EQ(battery.get_value(), -1);
    EXPECT_FALSE(battery.get_charging());
}

TEST(Battery, DrawsNoPixelTwice) {
    for (const int level : {-1, 0, 10, 60, 100}) {
        for (const bool charging : {false, true}) {
            styled<u8g2gl_battery> battery;
            battery.set_coords(0, 0, 24, 14);
            battery.set_charging(charging);
            battery.set_value(level);
            EXPECT_TRUE(draws_once(battery, 24, 14)) << level << charging;
        }
    }
}

// --- The signal ---

TEST(Signal, TakesWifiStrengthsAsTheyAre) {
    EXPECT_EQ(level_for(-120), 0);
    EXPECT_EQ(level_for(-91), 0);
    EXPECT_EQ(level_for(-90), 1);
    EXPECT_EQ(level_for(-77), 1);
    EXPECT_EQ(level_for(-76), 2);
    EXPECT_EQ(level_for(-64), 2);
    EXPECT_EQ(level_for(-63), 3);
    EXPECT_EQ(level_for(-51), 3);
    EXPECT_EQ(level_for(-50), 4);
    EXPECT_EQ(level_for(-1), 4);
}

TEST(Signal, ZeroIsUnknownOnlyWhenTheWholeRangeIsBelowIt) {
    u8g2gl_signal signal;
    EXPECT_EQ(signal.get_level(), -1);
    EXPECT_EQ(level_for(0), -1);
    EXPECT_EQ(level_for(31), -1);
    EXPECT_EQ(level_for(U8G2GL_NO_READING), -1);
    signal.set_range(u8g2gl_range_of<0, 100>::value);
    signal.set_value(0);
    EXPECT_EQ(signal.get_level(), 1);
    signal.set_range(u8g2gl_range_of<-50, 0>::value);
    EXPECT_EQ(signal.get_level(), 4);
}

TEST(Signal, TheLargestRangeDoesNotOverflow) {
    constexpr int32_t lowest = std::numeric_limits<int32_t>::min() + 1;
    constexpr int32_t highest = std::numeric_limits<int32_t>::max();
    u8g2gl_subject_int_n<1> strength(lowest);
    u8g2gl_signal signal;
    signal.set_range(u8g2gl_range_of<lowest, highest>::value);
    ASSERT_TRUE(signal.bind_value(&strength));
    EXPECT_EQ(signal.get_level(), 1);
    strength.set(0);
    EXPECT_EQ(signal.get_level(), 2);
    strength.set(highest);
    EXPECT_EQ(signal.get_level(), 4);
    strength.set(lowest);
    EXPECT_EQ(signal.get_level(), 1);
}

TEST(Signal, TheLinesAreAThirdAndTwoThirdsOfTheWayInAnyRange) {
    u8g2gl_signal signal;
    const auto holds = [&](const u8g2gl_range& range) {
        signal.set_range(range);
        const int64_t span = static_cast<int64_t>(range.max_value) - range.min_value;
        for (int64_t value = range.min_value; value < range.max_value; ++value) {
            signal.set_value(static_cast<int32_t>(value));
            const int64_t threefold = (value - range.min_value) * 3;
            ASSERT_EQ(signal.get_level(), 1 + (threefold >= span ? 1 : 0) + (threefold >= 2 * span ? 1 : 0))
                << value << " in " << range.min_value << " to " << range.max_value;
        }
    };
    holds(u8g2gl_range_of<1, 2>::value);
    holds(u8g2gl_range_of<1, 3>::value);
    holds(u8g2gl_range_of<1, 4>::value);
    holds(u8g2gl_range_of<0, 31>::value);
    holds(u8g2gl_range_of<0, 100>::value);
    holds(u8g2gl_range_of<-20, 21>::value);
}

TEST(Signal, ABoundOneWaitsForAQuarterStepPastTheLine) {
    u8g2gl_subject_int_n<1> strength(-70);
    u8g2gl_signal signal;
    ASSERT_TRUE(signal.bind_value(&strength));
    ASSERT_EQ(signal.get_level(), 2);
    // Three steps begin at -63. The margin is 3.
    strength.set(-61);
    EXPECT_EQ(signal.get_level(), 2);
    strength.set(-60);
    EXPECT_EQ(signal.get_level(), 3);
    strength.set(-66);
    EXPECT_EQ(signal.get_level(), 3);
    strength.set(-67);
    EXPECT_EQ(signal.get_level(), 2);
    // A long way at once is shown as it is.
    strength.set(-40);
    EXPECT_EQ(signal.get_level(), 4);
    strength.set(-100);
    EXPECT_EQ(signal.get_level(), 0);
}

TEST(Signal, LosingAndFindingTheSignalIsNeverHeldBack) {
    u8g2gl_subject_int_n<1> strength(0);
    u8g2gl_signal signal;
    ASSERT_TRUE(signal.bind_value(&strength));
    EXPECT_EQ(signal.get_level(), -1);
    strength.set(-63);
    EXPECT_EQ(signal.get_level(), 3);
    strength.set(0);
    EXPECT_EQ(signal.get_level(), -1);
}

TEST(Signal, AValueSetDirectlyIsShownExactly) {
    u8g2gl_signal signal;
    signal.set_value(-64);
    EXPECT_EQ(signal.get_level(), 2);
    signal.set_value(-63);
    EXPECT_EQ(signal.get_level(), 3);
}

TEST(Signal, AModemsFourBarsNeedNoMargin) {
    u8g2gl_subject_int_n<1> bars(1);
    u8g2gl_signal signal;
    signal.set_range(u8g2gl_range_of<1, 4>::value);
    ASSERT_TRUE(signal.bind_value(&bars));
    for (const int level : {0, 1, 2, 3, 4, 3, 2, 1, 0}) {
        bars.set(level);
        EXPECT_EQ(signal.get_level(), level);
    }
}

TEST(Signal, AReadingThatChangesNothingSendsNoFrame) {
    u8g2gl_subject_int_n<1> strength(-70);
    u8g2gl_signal signal;
    ASSERT_TRUE(signal.bind_value(&strength));
    signal.clear_dirty();
    strength.set(-72);
    strength.set(-62);
    EXPECT_FALSE(signal.is_dirty());
    strength.set(-55);
    EXPECT_TRUE(signal.is_dirty());
}

TEST(Signal, DrawsNothingWithoutAKind) {
    real_display display;
    u8g2gl_signal signal;
    signal.set_coords(0, 0, 12, 9);
    EXPECT_EQ(display.picture(signal, 12, 9), picture_t(9, std::string(12, '.')));
}

TEST(Signal, DrawsNoPixelTwice) {
    for (const u8g2gl_signal_type* type : {&u8g2gl_signal_bars, &u8g2gl_signal_wifi}) {
        for (const int value : {0, -95, -70, -40}) {
            styled<u8g2gl_signal> signal;
            signal.set_coords(0, 0, 24, 17);
            signal.set_type(*type);
            signal.set_value(value);
            EXPECT_TRUE(draws_once(signal, 24, 17)) << value;
        }
    }
}

// --- Both ---

TEST(StatusIcons, StayInsideTheirBoxAtAnySize) {
    real_display display;
    for (int16_t w = 1; w <= 40; ++w) {
        for (int16_t h = 1; h <= 30; ++h) {
            u8g2gl_battery battery;
            u8g2gl_signal signal;
            const auto check = [&](u8g2gl_obj& obj, const char* name) {
                obj.set_coords(8, 8, w, h);
                const picture_t picture = display.picture(obj, 64, 48);
                for (int y = 0; y < 48; ++y) {
                    for (int x = 0; x < 64; ++x) {
                        if (picture[y][x] == '#' && (x < 8 || y < 8 || x >= 8 + w || y >= 8 + h)) {
                            ADD_FAILURE() << name << " " << w << "x" << h << " at " << x - 8 << "," << y - 8;
                            return;
                        }
                    }
                }
            };
            for (const bool charging : {false, true}) {
                battery.set_charging(charging);
                battery.set_orientation(w < h ? U8G2GL_ORIENTATION_VERTICAL : U8G2GL_ORIENTATION_HORIZONTAL);
                check(battery, "battery");
            }
            for (const u8g2gl_signal_type* type : {&u8g2gl_signal_bars, &u8g2gl_signal_wifi}) {
                signal.set_type(*type);
                signal.set_value(U8G2GL_NO_READING);
                check(signal, type == &u8g2gl_signal_bars ? "bars" : "wifi");
                signal.set_value(-40);
                check(signal, type == &u8g2gl_signal_bars ? "bars" : "wifi");
            }
        }
    }
}

TEST(StatusIcons, AFocusedOneIsDarkOnLit) {
    real_display display;
    styled<u8g2gl_signal> signal;
    signal.set_coords(0, 0, 12, 9);
    signal.set_type(u8g2gl_signal_wifi);
    signal.set_value(-40);
    const picture_t normal = display.picture(signal, 12, 9);
    signal.set_invert(true);
    const picture_t inverted = display.picture(signal, 12, 9);
    for (size_t y = 0; y < normal.size(); ++y) {
        for (size_t x = 0; x < normal[y].size(); ++x) {
            EXPECT_NE(normal[y][x], inverted[y][x]);
        }
    }
}
