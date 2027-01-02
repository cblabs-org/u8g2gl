/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_gauge.cpp
 *
 * Purpose: The gauge in its three styles, and the progress bar with a range,
 *          drawn by the runtime compiled against real U8G2: that the ends of
 *          the range are the ends of the scale, that nothing leaves the box at
 *          any size, and what each looks like at the small sizes where a pixel
 *          shows.
 *
 * Description: Property checks over sizes from 24 to 128 pixels, then pictures.
 */
#include <gtest/gtest.h>
#include <U8g2lib.h>

#include <cmath>
#include <cstdlib>
#include <string>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_range.h"
#include "core/u8g2gl_tree.h"
#include "draw/u8g2gl_draw.h"
#include "styled.h"
#include "widgets/gauge/u8g2gl_gauge.h"
#include "widgets/progress_bar/u8g2gl_range_bar.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kSide = 128;  // the display is this wide and this high
constexpr int kSizes[] = {24, 25, 31, 32, 40, 48, 63, 64, 96, 127, 128};

using picture_t = std::vector<std::string>;

// A real U8G2 C++ object over a full 128 by 128 frame, with no hardware behind it.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_sh1107_seeed_128x128, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_16_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& raw() { return display_; }

    // One element drawn alone, as '#' and '.', a string to a row.
    picture_t picture(u8g2gl_obj& obj, int w = kSide, int h = kSide) {
        display_.clearBuffer();
        u8g2gl_obj* const objs[] = {&obj};
        const uint8_t parents[] = {U8G2GL_NO_PARENT};
        u8g2gl_render_object(display_, objs, parents, 0);
        return shown(w, h);
    }

    // The buffer as it is.
    picture_t shown(int w = kSide, int h = kSide) {
        const uint8_t* buffer = display_.getBufferPtr();
        picture_t rows;
        for (int y = 0; y < h; ++y) {
            std::string row;
            for (int x = 0; x < w; ++x) {
                row += ((buffer[(y / 8) * kSide + x] >> (y % 8)) & 1) != 0 ? '#' : '.';
            }
            rows.push_back(row);
        }
        return rows;
    }

private:
    U8G2 display_;
};

// text_of
// A picture as one string, a row to a line, so a failure shows it.
std::string text_of(const picture_t& rows) {
    std::string text = "\n";
    for (const std::string& row : rows) text += row + "\n";
    return text;
}

int lit(const picture_t& rows) {
    int count = 0;
    for (const std::string& row : rows) {
        for (const char c : row) count += c == '#' ? 1 : 0;
    }
    return count;
}

// covers
// Whether every pixel lit in `smaller` is lit in `larger`.
bool covers(const picture_t& larger, const picture_t& smaller) {
    for (size_t y = 0; y < smaller.size(); ++y) {
        for (size_t x = 0; x < smaller[y].size(); ++x) {
            if (smaller[y][x] == '#' && larger[y][x] != '#') return false;
        }
    }
    return true;
}

// inside
// Whether nothing is lit outside a box.
bool inside(const picture_t& rows, int left, int top, int w, int h) {
    for (int y = 0; y < static_cast<int>(rows.size()); ++y) {
        for (int x = 0; x < static_cast<int>(rows[y].size()); ++x) {
            if (rows[y][x] == '#' && (x < left || y < top || x >= left + w || y >= top + h)) return false;
        }
    }
    return true;
}

// near_lit
// Whether a pixel within one of a point is lit.
bool near_lit(const picture_t& rows, double x, double y) {
    for (int py = 0; py < static_cast<int>(rows.size()); ++py) {
        for (int px = 0; px < static_cast<int>(rows[py].size()); ++px) {
            if (rows[py][px] == '#' && std::abs(px - x) <= 1.0 && std::abs(py - y) <= 1.0) return true;
        }
    }
    return false;
}

constexpr double kPi = 3.14159265358979323846;

}  // namespace

// --- The range's share ---

TEST(RangeShare, TheEndsAreExactAndValuesOutsideCountAsThem) {
    const u8g2gl_range& range = u8g2gl_range_of<-20, 50>::value;
    EXPECT_EQ(u8g2gl_range_share(range, -20, 270), 0);
    EXPECT_EQ(u8g2gl_range_share(range, 50, 270), 270);
    EXPECT_EQ(u8g2gl_range_share(range, 15, 270), 135);
    EXPECT_EQ(u8g2gl_range_share(range, -300, 270), 0);
    EXPECT_EQ(u8g2gl_range_share(range, 300, 270), 270);
    const u8g2gl_range& all = u8g2gl_range_of<INT32_MIN, INT32_MAX>::value;
    EXPECT_EQ(u8g2gl_range_share(all, INT32_MIN, 360), 0);
    EXPECT_EQ(u8g2gl_range_share(all, INT32_MAX, 360), 360);
    EXPECT_EQ(u8g2gl_range_share(all, 0, 360), 180);
}

// --- The gauge: what it holds ---

TEST(Gauge, GaugesThatLookTheSameShareOneConstant) {
    EXPECT_EQ((&u8g2gl_dial_of<u8g2gl_gauge_needle>::value),
              (&u8g2gl_dial_of<u8g2gl_gauge_needle, 135, 45, 11, 5, 0, 0, 0, 0, 0, true>::value));
}

TEST(Gauge, DrawsNothingUntilItHasADial) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 64, 64);
    gauge.set_value(50);
    EXPECT_EQ(lit(display.picture(gauge)), 0);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line>::value);
    EXPECT_GT(lit(display.picture(gauge)), 0);
}

TEST(Gauge, UnsetDialHoldsTheSameSettingsAsDialOfDoes) {
    // The designer starts from the first, and generated code from the second.
    u8g2gl_gauge gauge;
    const u8g2gl_dial& unset = gauge.get_dial();
    const u8g2gl_dial& usual = u8g2gl_dial_of<u8g2gl_gauge_needle>::value;
    EXPECT_EQ(unset.draw, nullptr);
    EXPECT_EQ(unset.start_angle, usual.start_angle);
    EXPECT_EQ(unset.end_angle, usual.end_angle);
    EXPECT_EQ(unset.ticks, usual.ticks);
    EXPECT_EQ(unset.major_every, usual.major_every);
    EXPECT_EQ(unset.tick_length, usual.tick_length);
    EXPECT_EQ(unset.major_length, usual.major_length);
    EXPECT_EQ(unset.needle_length, usual.needle_length);
    EXPECT_EQ(unset.needle_width, usual.needle_width);
    EXPECT_EQ(unset.arc_width, usual.arc_width);
    EXPECT_EQ(unset.track, usual.track);
}

TEST(Gauge, FollowsItsSubjectAndKeepsTheRealValue) {
    u8g2gl_subject_int speed;
    u8g2gl_gauge gauge;
    ASSERT_TRUE(gauge.bind_value(&speed));
    speed.set(150);
    EXPECT_EQ(gauge.get_value(), 150);  // outside 0 to 100, and kept
    EXPECT_FALSE(gauge.bind_value(nullptr));
    EXPECT_EQ(gauge.tick(0), U8G2GL_IDLE);
}

// --- The gauge: its scale and needle, at every size ---

TEST(Gauge, EveryTickStartsWithinAPixelOfItsPlaceOnTheRim) {
    real_display display;
    for (const int size : kSizes) {
        u8g2gl_gauge gauge;
        gauge.set_coords(0, 0, static_cast<int16_t>(size), static_cast<int16_t>(size));
        gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line, 135, 45, 11, 0, 1, 1, 1>::value);  // ticks of one pixel
        const picture_t rows = display.picture(gauge);
        const double radius = (size - 1) / 2;
        for (int i = 0; i < 11; ++i) {
            const double at = (135 + 27.0 * i) * kPi / 180;
            EXPECT_TRUE(near_lit(rows, radius + radius * std::cos(at), radius + radius * std::sin(at)))
                << "size " << size << ", tick " << i;
        }
    }
}

TEST(Gauge, TheNeedleMeetsTheFirstAndLastTickAtTheEndsOfTheRange) {
    real_display display;
    for (const int size : kSizes) {
        const int16_t side = static_cast<int16_t>(size);
        // Two ticks the whole length of the radius are where the needle is to be.
        u8g2gl_gauge ticks;
        ticks.set_coords(0, 0, side, side);
        ticks.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line, 135, 45, 2, 0, 255, 255, 1>::value);
        const picture_t spokes = display.picture(ticks);
        for (const int32_t value : {-20, 50}) {
            u8g2gl_gauge gauge;
            gauge.set_coords(0, 0, side, side);
            gauge.set_range(u8g2gl_range_of<-20, 50>::value);
            gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line, 135, 45, 0>::value);
            gauge.set_value(value);
            const picture_t needle = display.picture(gauge);
            EXPECT_TRUE(covers(spokes, needle)) << "size " << size << ", value " << value << text_of(needle);
            const double radius = (size - 1) / 2;
            const double at = (value < 0 ? 135 : 45) * kPi / 180;
            EXPECT_TRUE(near_lit(needle, radius + radius * std::cos(at), radius + radius * std::sin(at)));
        }
    }
}

TEST(Gauge, StaysInItsBoxInEveryStyleAtEverySizeAndValue) {
    real_display display;
    const u8g2gl_dial* const dials[] = {
        &u8g2gl_dial_of<u8g2gl_gauge_needle>::value, &u8g2gl_dial_of<u8g2gl_gauge_line>::value,
        &u8g2gl_dial_of<u8g2gl_gauge_arc>::value, &u8g2gl_dial_of<u8g2gl_gauge_needle, 0, 360>::value,
        &u8g2gl_dial_of<u8g2gl_gauge_arc, 0, 360>::value};
    for (const u8g2gl_dial* dial : dials) {
        for (int size = 1; size <= 120; size += size < 12 ? 1 : 9) {
            for (int value = 0; value <= 100; value += 20) {
                u8g2gl_gauge gauge;
                gauge.set_coords(5, 3, static_cast<int16_t>(size), static_cast<int16_t>(size));
                gauge.set_dial(*dial);
                gauge.set_value(value);
                EXPECT_TRUE(inside(display.picture(gauge), 5, 3, size, size)) << "size " << size << ", value " << value;
            }
        }
    }
}

TEST(Gauge, IsCentredInABoxThatIsNotSquareAndInsideItsPadding) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 100, 31);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_arc, 0, 360>::value);
    gauge.set_value(100);
    EXPECT_TRUE(inside(display.picture(gauge), 34, 0, 31, 31));
    u8g2gl_style style;
    style.padding = 4;
    gauge.set_look(style);
    const picture_t padded = display.picture(gauge);
    EXPECT_TRUE(inside(padded, 38, 4, 23, 23));
    EXPECT_GT(lit(padded), 0);
}

// --- The gauge: the arc ---

TEST(Gauge, TheArcIsEmptyAtTheLowestFullAtTheHighestAndNeverShrinks) {
    real_display display;
    for (const int size : kSizes) {
        u8g2gl_gauge gauge;
        gauge.set_coords(0, 0, static_cast<int16_t>(size), static_cast<int16_t>(size));
        gauge.set_range(u8g2gl_range_of<-20, 50>::value);
        gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_arc, 135, 45, 0, 0, 0, 0, 0, 0, 6, false>::value);
        picture_t last;
        for (int32_t value = -20; value <= 50; ++value) {
            gauge.set_value(value);
            const picture_t now = display.picture(gauge);
            if (value == -20) {
                EXPECT_EQ(lit(now), 0) << "size " << size;
            } else {
                EXPECT_TRUE(covers(now, last)) << "size " << size << ", value " << value;
            }
            last = now;
        }
        display.raw().clearBuffer();
        const int16_t radius = static_cast<int16_t>((size - 1) / 2);
        u8g2gl_draw_arc(display.raw(), radius, radius, radius, 135, 405, 6);
        EXPECT_EQ(text_of(last), text_of(display.shown())) << "size " << size;
    }
}

TEST(Gauge, TheTrackShowsWhatIsNotFilledAndNothingWhenFull) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 64, 64);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_arc>::value);
    EXPECT_GT(lit(display.picture(gauge)), 100);  // at the lowest: the track alone
    gauge.set_value(100);
    const picture_t with = display.picture(gauge);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_arc, 135, 45, 11, 5, 0, 0, 0, 0, 0, false>::value);
    EXPECT_EQ(text_of(with), text_of(display.picture(gauge)));
}

TEST(Gauge, InvertedItFillsTheBoxAndClearsTheDial) {
    real_display display;
    for (const u8g2gl_dial* dial : {&u8g2gl_dial_of<u8g2gl_gauge_needle>::value, &u8g2gl_dial_of<u8g2gl_gauge_arc>::value}) {
        u8g2gl_gauge gauge;
        gauge.set_coords(0, 0, 40, 40);
        gauge.set_dial(*dial);
        gauge.set_value(30);
        const int normal = lit(display.picture(gauge));
        u8g2gl_style style;
        style.invert = true;
        gauge.set_look(style);
        EXPECT_EQ(lit(display.picture(gauge)), 40 * 40 - normal);
    }
}

// --- The progress bar with a range ---

TEST(RangeBar, FillsByHowFarThroughTheRangeAndOnlyTheHighestIsFull) {
    u8g2gl_range_bar bar;
    bar.set_range(u8g2gl_range_of<-20, 50>::value);
    const int32_t cases[][2] = {{-20, 0}, {-100, 0}, {15, 50}, {49, 98}, {50, 100}, {500, 100}};
    for (const auto& c : cases) {
        bar.set_value(c[0]);
        EXPECT_EQ(bar.get_value(), c[1]) << c[0];
    }
    bar.set_range(u8g2gl_range_of<0, 1000000>::value);
    bar.set_value(999999);
    EXPECT_EQ(bar.get_value(), 99);
    bar.set_range(u8g2gl_range_of<INT32_MIN, INT32_MAX>::value);
    bar.set_value(INT32_MAX - 1);
    EXPECT_EQ(bar.get_value(), 99);
    bar.set_value(INT32_MAX);
    EXPECT_EQ(bar.get_value(), 100);
    bar.set_value(0);
    EXPECT_EQ(bar.get_value(), 50);
}

TEST(RangeBar, WithNoRangeIsThePlainBarPixelForPixel) {
    real_display display;
    for (int value = -5; value <= 105; value += 5) {
        u8g2gl_progress_bar plain;
        u8g2gl_range_bar ranged;
        plain.set_coords(2, 2, 77, 12);
        ranged.set_coords(2, 2, 77, 12);
        plain.set_value(value);
        ranged.set_value(value);
        EXPECT_EQ(text_of(display.picture(plain)), text_of(display.picture(ranged))) << value;
    }
}

TEST(RangeBar, AnimatesAndFollowsASubjectInItsRange) {
    u8g2gl_subject_int outside;
    outside.set(15);
    u8g2gl_range_bar bar;
    bar.set_range(u8g2gl_range_of<-20, 50>::value);
    ASSERT_TRUE(bar.bind_value(&outside));
    EXPECT_EQ(bar.get_value(), 50);
    bar.set_animate_duration_ms(100);
    outside.set(50);
    EXPECT_EQ(bar.get_value(), 50);
    EXPECT_EQ(bar.get_target_value(), 100);
    bar.tick(1000);
    bar.tick(1050);
    EXPECT_EQ(bar.get_value(), 75);
    bar.tick(1100);
    EXPECT_EQ(bar.get_value(), 100);
}

// --- What they look like ---

// The smallest dial, where every pixel shows, at 30 of 100.

TEST(Gauge, LooksLikeThisInTheNeedleStyle) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 24, 24);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_needle>::value);
    gauge.set_value(30);
    const picture_t expected = {
        "...........#............",
        "......#....#....#.......",
        "......#....#....#.......",
        "........................",
        "........................",
        "..##...............##...",
        "........................",
        ".....##.................",
        "......###...............",
        "##.....####..........##.",
        "........#####...........",
        ".........####...........",
        "..........##............",
        "........................",
        ".#...................#..",
        "........................",
        "........................",
        ".....#...........#......",
        "....#.............#.....",
        "...#...............#....",
        "........................",
        "........................",
        "........................",
        "........................",
    };
    EXPECT_EQ(text_of(display.picture(gauge, 24, 24)), text_of(expected));
}

TEST(Gauge, LooksLikeThisInTheLineStyle) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 24, 24);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line>::value);
    gauge.set_value(30);
    const picture_t expected = {
        "...........#............",
        "......#....#....#.......",
        "......#....#....#.......",
        "........................",
        "........................",
        "..##...............##...",
        "........................",
        ".....#..................",
        "......##................",
        "##......#............##.",
        ".........##.............",
        "...........#............",
        "........................",
        "........................",
        ".#...................#..",
        "........................",
        "........................",
        ".....#...........#......",
        "....#.............#.....",
        "...#...............#....",
        "........................",
        "........................",
        "........................",
        "........................",
    };
    EXPECT_EQ(text_of(display.picture(gauge, 24, 24)), text_of(expected));
}

TEST(Gauge, LooksLikeThisInTheArcStyle) {
    real_display display;
    u8g2gl_gauge gauge;
    gauge.set_coords(0, 0, 24, 24);
    gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_arc>::value);
    gauge.set_value(30);
    const picture_t expected = {
        "........................",
        "........#######.........",
        "......##.......##.......",
        ".....#...........#......",
        "....#.............#.....",
        "..##...............#....",
        ".####...............#...",
        ".###................#...",
        "####.................#..",
        "###..................#..",
        "###..................#..",
        "###..................#..",
        "###..................#..",
        "###..................#..",
        "####.................#..",
        ".###................#...",
        ".####...............#...",
        "..###..............#....",
        "..###.............#.....",
        "...#....................",
        "........................",
        "........................",
        "........................",
        "........................",
    };
    EXPECT_EQ(text_of(display.picture(gauge, 24, 24)), text_of(expected));
}
