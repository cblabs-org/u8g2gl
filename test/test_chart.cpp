/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_chart.cpp
 *
 * Purpose: Holds the chart to what it promises of each kind: where a reading is
 *          drawn, that no spike is lost, that the past does not flicker, that
 *          nothing leaves the box, how the automatic scale rounds, and how peak
 *          marks fall and stop.
 *
 * Description: Compiled against real U8G2, so the expected pictures below are
 *              what a panel shows.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <algorithm>
#include <array>
#include <cstdint>
#include <cstdlib>
#include <string>
#include <utility>
#include <vector>

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_range.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"
#include "widgets/chart/u8g2gl_chart.h"
#include "widgets/chart/u8g2gl_peak_chart.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kWidth = 256;
constexpr int kHeight = 64;

using picture_t = std::vector<std::string>;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1322_nhd_256x64, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), kHeight / 8, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    // Renders one element and returns the top-left `w` x `h` pixels as text,
    // '#' lit and '.' dark, one string for each row.
    picture_t picture(u8g2gl_obj& obj, int w, int h) {
        display_.clearBuffer();
        u8g2gl_obj* const objs[] = {&obj};
        const uint8_t parents[] = {U8G2GL_NO_PARENT};
        u8g2gl_render_object(display_, objs, parents, 0);
        picture_t rows;
        for (int y = 0; y < h; ++y) {
            std::string row;
            for (int x = 0; x < w; ++x) {
                row += ((memory_[static_cast<size_t>((y / 8) * kWidth + x)] >> (y % 8)) & 1) != 0 ? '#' : '.';
            }
            rows.push_back(row);
        }
        return rows;
    }

private:
    U8G2 display_;
    std::array<uint8_t, static_cast<size_t>(kWidth * kHeight / 8)> memory_{};
};

// text_of
// A picture as one string, a row to a line, so a failure shows it.
std::string text_of(const picture_t& rows) {
    std::string text = "\n";
    for (const std::string& row : rows) {
        text += row + "\n";
    }
    return text;
}

// column_of
// One column of a picture, top to bottom.
std::string column_of(const picture_t& rows, size_t x) {
    std::string column;
    for (const std::string& row : rows) {
        column += row[x];
    }
    return column;
}

// fill
// Adds every one of some readings.
void fill(u8g2gl_series_base& series, const std::vector<int32_t>& readings) {
    for (const int32_t reading : readings) {
        series.add(reading);
    }
}

// auto_scale
// The automatic scale of some readings, as {lowest, highest}.
std::pair<int32_t, int32_t> auto_scale(const std::vector<int32_t>& readings, int32_t smallest = 1, bool from_zero = false) {
    u8g2gl_series_n<int32_t, 32> series;
    fill(series, readings);
    int32_t lowest = -7;
    int32_t highest = 7;
    u8g2gl_chart_scale_auto(series, smallest, from_zero, lowest, highest);
    return {lowest, highest};
}

using scale_t = std::pair<int32_t, int32_t>;

}  // namespace

// --- A value's place ---

TEST(ChartArea, TheEndsAreExactAndTheMiddleIsRounded) {
    const u8g2gl_chart_area area{0, 0, 10, 10, -10, 10};
    EXPECT_EQ(area.place(-10, 20), 0);
    EXPECT_EQ(area.place(0, 20), 10);
    EXPECT_EQ(area.place(10, 20), 20);
    EXPECT_EQ(area.place(-11, 20), 0);
    EXPECT_EQ(area.place(99, 20), 20);
    EXPECT_EQ(area.place(1, 7), 4);  // 3.85
}

TEST(ChartArea, TheWidestScaleDoesNotOverflow) {
    const u8g2gl_chart_area area{0, 0, 10, 10, INT32_MIN, INT32_MAX};
    EXPECT_EQ(area.place(INT32_MIN, 63), 0);
    EXPECT_EQ(area.place(0, 64), 32);
    EXPECT_EQ(area.place(INT32_MAX, 63), 63);
    EXPECT_EQ(area.place(INT32_MAX - 1, 63), 63);
}

TEST(ChartArea, AScaleTheWrongWayRoundPutsEverythingAtTheBottom) {
    const u8g2gl_chart_area area{0, 0, 10, 10, 5, 5};
    EXPECT_EQ(area.place(9, 20), 0);
}

// --- The automatic scale ---

TEST(ChartScale, BothEndsAreRoundedOutwards) {
    EXPECT_EQ(auto_scale({172, 240}), (scale_t{160, 240}));
    EXPECT_EQ(auto_scale({213, 238}), (scale_t{210, 240}));
    EXPECT_EQ(auto_scale({-38, 51}), (scale_t{-40, 60}));
    EXPECT_EQ(auto_scale({-238, -213}), (scale_t{-240, -210}));
    EXPECT_EQ(auto_scale({0, 5}), (scale_t{0, 5}));
    EXPECT_EQ(auto_scale({0, 6}), (scale_t{0, 6}));
    EXPECT_EQ(auto_scale({1, 1000000}), (scale_t{0, 1000000}));
}

TEST(ChartScale, ASteadyReadingHasTheSmallestRangeAroundIt) {
    EXPECT_EQ(auto_scale({205}, 10), (scale_t{200, 210}));
    EXPECT_EQ(auto_scale({205, 206}, 10), (scale_t{200, 210}));
    EXPECT_EQ(auto_scale({7}, 1), (scale_t{7, 8}));
}

TEST(ChartScale, ASteadyReadingLeavesTheScaleStill) {
    for (int reading = 201; reading < 210; ++reading) {
        EXPECT_EQ(auto_scale({reading, reading - 1}, 10), (scale_t{200, 210})) << reading;
    }
    EXPECT_EQ(auto_scale({209, 211}, 10), (scale_t{200, 220}));
    EXPECT_EQ(auto_scale({210}, 10), (scale_t{210, 220}));
    EXPECT_EQ(auto_scale({0}, 10), (scale_t{0, 10}));
    EXPECT_EQ(auto_scale({-1}, 10), (scale_t{-10, 0}));
}

TEST(ChartScale, BarsAlwaysShowZero) {
    EXPECT_EQ(auto_scale({80, 95}, 1, true), (scale_t{0, 100}));
    EXPECT_EQ(auto_scale({-80, -95}, 1, true), (scale_t{-100, 0}));
    EXPECT_EQ(auto_scale({0}, 10, true), (scale_t{0, 10}));
    EXPECT_EQ(auto_scale({-1}, 10, true), (scale_t{-10, 0}));
}

TEST(ChartScale, MissingReadingsDoNotCount) {
    EXPECT_EQ(auto_scale({U8G2GL_NO_READING, 10, U8G2GL_NO_READING, 20}), (scale_t{10, 20}));
    EXPECT_EQ(auto_scale({U8G2GL_NO_READING}), (scale_t{-7, 7}));  // nothing to go by
    EXPECT_EQ(auto_scale({}), (scale_t{-7, 7}));
}

TEST(ChartScale, TheEndsOfThirtyTwoBitsHold) {
    EXPECT_EQ(auto_scale({INT32_MIN + 1, INT32_MAX}), (scale_t{INT32_MIN, INT32_MAX}));
    EXPECT_EQ(auto_scale({INT32_MAX}, 10), (scale_t{INT32_MAX - 7, INT32_MAX}));
    EXPECT_EQ(auto_scale({INT32_MIN + 1}, 10).first, INT32_MIN);
    EXPECT_EQ(auto_scale({0}, INT32_MAX), (scale_t{0, INT32_MAX}));
}

TEST(ChartScale, AnyReadingsFitAndFillMoreThanATwelfth) {
    std::srand(7);
    for (int i = 0; i < 20000; ++i) {
        const int shift = std::rand() % 30;
        const int32_t a = (std::rand() >> shift) * (std::rand() % 2 == 0 ? 1 : -1);
        const int32_t b = a / 2 + (std::rand() >> (shift + 1));
        const scale_t scale = auto_scale({a, b});
        const int64_t low = std::min(a, b);
        const int64_t high = std::max(a, b);
        ASSERT_LE(scale.first, low);
        ASSERT_GE(scale.second, high);
        ASSERT_LT(scale.first, scale.second);
        // Five steps of readings at most, and under one more at each end. The
        // narrowest spans are one or two whole numbers, and always widened.
        if (high - low > 2) {
            ASSERT_LE(static_cast<int64_t>(scale.second) - scale.first, (high - low) * 5 / 2 + 2) << a << " " << b;
        }
    }
}

// --- The line ---

TEST(Chart, ALineRunsFromTheOldestToTheNewest) {
    real_display display;
    u8g2gl_series_n<int8_t, 5, 1> series;
    fill(series, {0, 4, 2, 2, 4});
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 9, 5);
    chart.set_range(u8g2gl_range_of<0, 4>::value);
    chart.set_type(u8g2gl_chart_line);
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_EQ(text_of(display.picture(chart, 9, 5)), text_of({
                                                         "..#.....#",
                                                         ".#.#...#.",
                                                         ".#..###..",
                                                         "#........",
                                                         "#........",
                                                     }));
}

TEST(Chart, APartFullLineGrowsFromTheRight) {
    real_display display;
    u8g2gl_series_n<int8_t, 9, 1> series;
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 9, 3);
    chart.set_range(u8g2gl_range_of<0, 2>::value);
    chart.set_type(u8g2gl_chart_line);
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_EQ(text_of(display.picture(chart, 9, 3)), text_of({".........", ".........", "........."}));
    fill(series, {2, 1, 0});
    EXPECT_EQ(text_of(display.picture(chart, 9, 3)), text_of({"......#..", ".......#.", "........#"}));
}

TEST(Chart, AMissingReadingBreaksTheLine) {
    real_display display;
    u8g2gl_series_n<int8_t, 9, 1> series;
    fill(series, {1, 1, 1, U8G2GL_NO_READING, U8G2GL_NO_READING, 1, 1, U8G2GL_NO_READING, 1});
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 9, 1);
    chart.set_type(u8g2gl_chart_line);
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_EQ(text_of(display.picture(chart, 9, 1)), text_of({"###..##.#"}));
}

TEST(Chart, AReadingOffTheScaleIsAtItsEdge) {
    real_display display;
    u8g2gl_series_n<int16_t, 3, 1> series;
    fill(series, {-500, 1, 500});
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 3, 3);
    chart.set_range(u8g2gl_range_of<0, 2>::value);
    chart.set_type(u8g2gl_chart_line);
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_EQ(text_of(display.picture(chart, 3, 3)), text_of({"..#", ".#.", "#.."}));
}

TEST(Chart, OneSpikeInTheLongestSeriesShows) {
    real_display display;
    static u8g2gl_series_n<uint8_t, U8G2GL_SERIES_MAX_LENGTH, 1> series;
    for (int i = 0; i < U8G2GL_SERIES_MAX_LENGTH; ++i) {
        series.add(i == 9000 ? 100 : 0);
    }
    for (const u8g2gl_chart_type* type : {&u8g2gl_chart_line, &u8g2gl_chart_trace}) {
        u8g2gl_chart chart;
        chart.set_coords(0, 0, 128, 20);
        chart.set_type(*type);
        ASSERT_TRUE(chart.bind_series(&series));
        const picture_t picture = display.picture(chart, 128, 20);
        EXPECT_EQ(std::count(picture[0].begin(), picture[0].end(), '#'), 1);
        EXPECT_EQ(column_of(picture, picture[0].find('#')), std::string(20, '#'));
    }
}

TEST(Chart, AFullTurnOfTheSeriesMovesNoPastColumnExceptBySliding) {
    real_display display;
    constexpr int kLong = 300;
    constexpr int kWide = 64;
    u8g2gl_series_n<int16_t, kLong, 1> series;
    u8g2gl_chart chart;
    chart.set_coords(0, 0, kWide, 24);
    chart.set_type(u8g2gl_chart_line);
    ASSERT_TRUE(chart.bind_series(&series));
    std::srand(3);
    for (int i = 0; i < kLong; ++i) {
        series.add(std::rand() % 101);
    }
    picture_t before = display.picture(chart, kWide, 24);
    for (int i = 0; i < 2 * kLong; ++i) {
        series.add(std::rand() % 101);
        const picture_t after = display.picture(chart, kWide, 24);
        // The column the newest is in changes, and the line to it; so does the
        // oldest. Every other is what it was, or what was at its right.
        const auto moved_by = [&](size_t shift) {
            for (size_t x = 2; x + 3 < static_cast<size_t>(kWide); ++x) {
                if (column_of(after, x) != column_of(before, x + shift)) return false;
            }
            return true;
        };
        ASSERT_TRUE(moved_by(0) || moved_by(1)) << i << text_of(before) << text_of(after);
        before = after;
    }
}

// --- The trace ---

TEST(Chart, ATraceOverwritesItselfFromTheLeft) {
    real_display display;
    u8g2gl_series_n<int8_t, 9, 1> series;
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 9, 2);
    chart.set_range(u8g2gl_range_of<0, 1>::value);
    chart.set_type(u8g2gl_chart_trace);
    ASSERT_TRUE(chart.bind_series(&series));
    fill(series, {0, 0, 0});
    EXPECT_EQ(text_of(display.picture(chart, 9, 2)), text_of({".........", "###......"}));
    fill(series, {0, 0, 0, 0, 0, 0});
    EXPECT_EQ(text_of(display.picture(chart, 9, 2)), text_of({".........", "#########"}));
    fill(series, {1, 1});  // a gap of one goes ahead of them
    EXPECT_EQ(text_of(display.picture(chart, 9, 2)), text_of({"##.......", "...######"}));
}

// --- The bars ---

TEST(Chart, BarsStandOnZeroAndFillTheWidth) {
    real_display display;
    u8g2gl_series_n<int8_t, 4, 1> series;
    fill(series, {2, -1, 0, U8G2GL_NO_READING});
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 11, 4);
    chart.set_range(u8g2gl_range_of<-2, 2>::value);
    chart.set_type(u8g2gl_chart_bar);
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_EQ(text_of(display.picture(chart, 11, 4)), text_of({
                                                          "##.........",
                                                          "##.........",
                                                          "...##......",
                                                          "...........",
                                                      }));
    chart.set_bar_gap(0);
    EXPECT_EQ(display.picture(chart, 11, 4)[2], "..###......");
    // Zero is off this scale, so they stand on its nearest edge.
    fill(series, {1, 2, 2, 2});
    chart.set_range(u8g2gl_range_of<1, 2>::value);
    EXPECT_EQ(display.picture(chart, 11, 4)[3], "..#########");
}

TEST(Chart, MoreBarsThanColumnsStillShowTheTallest) {
    real_display display;
    u8g2gl_series_n<uint8_t, 100, 1> series;
    for (int i = 0; i < 100; ++i) {
        series.add(i == 41 ? 100 : 10);
    }
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 20, 10);
    chart.set_type(u8g2gl_chart_bar);
    ASSERT_TRUE(chart.bind_series(&series));
    const picture_t picture = display.picture(chart, 20, 10);
    EXPECT_EQ(std::count(picture[0].begin(), picture[0].end(), '#'), 1);
    EXPECT_EQ(picture[9], std::string(20, '#'));
}

// --- Numbers and grid ---

TEST(Chart, TheNumbersTakeTheirSpaceFromTheLeft) {
    real_display display;
    u8g2gl_series_n<int16_t, 8, 1> series;
    fill(series, {172, 180, 190, 200, 210, 220, 230, 240});
    styled<u8g2gl_chart> chart;
    chart.set_font(u8g2_font_4x6_tf);
    chart.set_coords(0, 0, 40, 20);
    chart.set_type(u8g2gl_chart_line);
    chart.set_scale(u8g2gl_chart_scale_auto);
    chart.set_decimals(1);
    chart.set_show_range(true);
    ASSERT_TRUE(chart.bind_series(&series));
    const picture_t picture = display.picture(chart, 40, 20);
    // 24.0 touches the top row and 16.0 the bottom one, in 15 columns, then two
    // are empty, then the line reaches from there to the right edge.
    const auto lit = [&](size_t row, size_t from, size_t to) { return picture[row].substr(from, to - from).find('#') != std::string::npos; };
    EXPECT_TRUE(lit(0, 0, 15)) << text_of(picture);
    EXPECT_TRUE(lit(19, 0, 15)) << text_of(picture);
    for (size_t y = 0; y < 20; ++y) {
        EXPECT_FALSE(lit(y, 15, 17)) << text_of(picture);
    }
    EXPECT_NE(column_of(picture, 17).find('#'), std::string::npos) << text_of(picture);
    EXPECT_EQ(picture[0][39], '#');
}

TEST(Chart, ALowChartShowsOnlyTheHighestNumber) {
    real_display display;
    styled<u8g2gl_chart> chart;
    chart.set_font(u8g2_font_4x6_tf);
    chart.set_coords(0, 0, 30, 9);
    chart.set_show_range(true);
    const picture_t picture = display.picture(chart, 30, 9);
    EXPECT_EQ(picture[8].find('#'), std::string::npos) << text_of(picture);
    EXPECT_NE(picture[0].find('#'), std::string::npos) << text_of(picture);
}

TEST(Chart, GridLinesAreEvenAndDotted) {
    real_display display;
    u8g2gl_chart chart;
    chart.set_coords(0, 0, 9, 9);
    chart.set_grid_lines(3);
    const picture_t picture = display.picture(chart, 9, 9);
    for (size_t y = 0; y < 9; ++y) {
        EXPECT_EQ(picture[y], y == 2 || y == 4 || y == 6 ? "#...#...#" : ".........") << y;
    }
}

// --- Every size, and every state of a series ---

TEST(Chart, NothingIsDrawnOutsideItsBox) {
    real_display display;
    u8g2gl_series_n<int16_t, 50, 1> series;
    std::srand(11);
    styled<u8g2gl_peak_chart> chart;
    chart.set_font(u8g2_font_4x6_tf);
    uint8_t peaks[50];
    chart.attach_buffer(0, peaks, sizeof(peaks));
    chart.set_decimals(2);
    chart.set_grid_lines(2);
    ASSERT_TRUE(chart.bind_series(&series));
    for (int filled = 0; filled < 130; filled += 13) {
        for (int i = 0; i < 13; ++i) {
            series.add(std::rand() % 7 == 0 ? U8G2GL_NO_READING : std::rand() % 4000 - 2000);
        }
        for (const int w : {1, 2, 3, 17, 49, 50, 51, 200}) {
            for (const int h : {1, 2, 5, 31, 60}) {
                for (const u8g2gl_chart_type* type : {&u8g2gl_chart_line, &u8g2gl_chart_trace, &u8g2gl_chart_bar}) {
                    for (const bool numbers : {false, true}) {
                        chart.set_coords(3, 2, static_cast<int16_t>(w), static_cast<int16_t>(h));
                        chart.set_type(*type);
                        chart.set_show_range(numbers);
                        chart.set_scale(numbers ? u8g2gl_chart_scale_auto : u8g2gl_chart_scale_fixed);
                        const picture_t picture = display.picture(chart, kWidth, kHeight);
                        for (int y = 0; y < kHeight; ++y) {
                            for (int x = 0; x < kWidth; ++x) {
                                if (x < 3 || x >= 3 + w || y < 2 || y >= 2 + h) {
                                    ASSERT_EQ(picture[static_cast<size_t>(y)][static_cast<size_t>(x)], '.') << w << "x" << h << " at " << x << "," << y;
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

TEST(Chart, AReadingRedrawsIt) {
    u8g2gl_series_n<uint8_t, 4, 1> series;
    u8g2gl_chart chart;
    ASSERT_TRUE(chart.bind_series(&series));
    EXPECT_FALSE(chart.bind_series(nullptr));
    chart.clear_dirty();
    series.add(5);
    EXPECT_TRUE(chart.is_dirty());
}

// --- Peak marks ---

TEST(PeakChart, AMarkFallsToItsBarAndThenNothingIsDrawn) {
    real_display display;
    u8g2gl_series_n<uint8_t, 2, 1> series;
    const uint8_t loud[] = {10, 4};
    const uint8_t quiet[] = {4, 4};
    series.set(loud, 2);
    uint8_t memory[2];
    u8g2gl_peak_chart chart;
    chart.set_coords(0, 0, 5, 10);
    chart.set_range(u8g2gl_range_of<0, 10>::value);
    chart.set_type(u8g2gl_chart_bar);
    chart.set_peak_fall_px_per_sec(10);
    chart.attach_buffer(0, memory, sizeof(memory));
    ASSERT_TRUE(chart.bind_series(&series));

    // --- A bar at its peak has no mark of its own ---
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), "##########");
    EXPECT_EQ(chart.tick(1000), U8G2GL_IDLE);

    // --- It falls: the mark stays, then follows at ten pixels a second ---
    series.set(quiet, 2);
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), "#.....####");
    EXPECT_NE(chart.tick(1050), U8G2GL_IDLE);
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), "#.....####");
    chart.tick(1200);
    const picture_t falling = display.picture(chart, 5, 10);
    EXPECT_EQ(column_of(falling, 0), "..#...####");
    EXPECT_EQ(column_of(falling, 3), "......####");

    // --- It lands, and the display is left alone ---
    chart.tick(3000);
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), "......####");
    chart.clear_dirty();
    EXPECT_EQ(chart.tick(4000), U8G2GL_IDLE);
    EXPECT_FALSE(chart.is_dirty());
}

TEST(PeakChart, MarksThatAreNeverDrawnStopToo) {
    real_display display;
    u8g2gl_series_n<uint8_t, 2, 1> series;
    series.add(90);
    uint8_t memory[2];
    u8g2gl_peak_chart chart;
    chart.set_coords(0, 0, 5, 50);
    chart.set_type(u8g2gl_chart_bar);
    chart.attach_buffer(0, memory, sizeof(memory));
    ASSERT_TRUE(chart.bind_series(&series));
    display.picture(chart, 5, 50);
    series.clear();
    display.picture(chart, 5, 50);
    uint32_t now = 0;
    chart.tick(now);
    for (int i = 0; i < 100; ++i) {
        chart.tick(now += 100);  // hidden from here: never drawn again
    }
    EXPECT_EQ(chart.tick(now + 100), U8G2GL_IDLE);
}

TEST(PeakChart, ALineHasNone) {
    real_display display;
    u8g2gl_series_n<uint8_t, 2, 1> series;
    fill(series, {90, 90});
    uint8_t memory[2];
    u8g2gl_peak_chart chart;
    chart.set_coords(0, 0, 5, 10);
    chart.set_type(u8g2gl_chart_bar);
    chart.attach_buffer(0, memory, sizeof(memory));
    ASSERT_TRUE(chart.bind_series(&series));
    display.picture(chart, 5, 10);
    chart.set_type(u8g2gl_chart_line);
    fill(series, {0, 0});
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), ".........#");
    EXPECT_EQ(chart.tick(0), U8G2GL_IDLE);
    // Nor do bars, when the marks are switched off.
    chart.set_type(u8g2gl_chart_bar);
    chart.set_peaks(false);
    EXPECT_EQ(column_of(display.picture(chart, 5, 10), 0), "..........");
}
