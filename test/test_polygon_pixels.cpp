/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_polygon_pixels.cpp
 *
 * Purpose: Proves in real U8G2 pixels that a polygon fills what it encloses,
 *          whatever its shape, and that its outline is part of the fill.
 *
 * Description: The expected fill is worked out here pixel by pixel, in exact
 *              64-bit arithmetic, and joined with the outline the library
 *              draws. Thousands of random shapes, dented and crossing, on and
 *              off the display, must match it. Two small pictures pin the
 *              outline itself. Also: flat shapes, the ends of int16_t, and
 *              inverting, which must flip each pixel once.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cmath>
#include <cstdint>
#include <random>
#include <string>
#include <vector>

#include "draw/u8g2gl_draw.h"
#include "draw/u8g2gl_draw_color.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr size_t kBytes = kWidth * kHeight / 8;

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
    std::array<uint8_t, kBytes>& memory() { return memory_; }
    bool lit(int x, int y) const { return ((memory_[static_cast<size_t>(x + y / 8 * kWidth)] >> (y % 8)) & 1) != 0; }
    std::string picture(int w, int h) const {
        std::string out = "\n";
        for (int y = 0; y < h; ++y) {
            for (int x = 0; x < w; ++x) { out += lit(x, y) ? '#' : '.'; }
            out += '\n';
        }
        return out;
    }

private:
    U8G2 display_;
    std::array<uint8_t, kBytes> memory_{};
};

using corners = std::vector<u8g2gl_point>;

u8g2gl_points all(const corners& list) { return {list.data(), static_cast<uint8_t>(list.size())}; }

// inside
// Even-odd, by exact 64-bit arithmetic: whether the pixel is enclosed.
bool inside(const corners& list, int x, int y) {
    bool in = false;
    for (size_t i = 0, before = list.size() - 1; i < list.size(); before = i++) {
        const u8g2gl_point& a = list[before];
        const u8g2gl_point& b = list[i];
        if ((a.y <= y) == (b.y <= y)) { continue; }
        const int64_t dy = b.y - a.y;
        const int64_t side = (static_cast<int64_t>(x) - a.x) * dy - (static_cast<int64_t>(y) - a.y) * (b.x - a.x);
        if (dy > 0 ? side > 0 : side < 0) { in = !in; }
    }
    return in;
}

// fills_as_it_should
// Whether the filled shape is its outline and every pixel it encloses, no more.
::testing::AssertionResult fills_as_it_should(const corners& list, int16_t x, int16_t y) {
    panel filled;
    panel outline;
    u8g2gl_draw_polygon(filled.display(), x, y, all(list));
    u8g2gl_draw_polygon(outline.display(), x, y, all(list), false);
    for (int row = 0; row < kHeight; ++row) {
        for (int column = 0; column < kWidth; ++column) {
            if (filled.lit(column, row) != (outline.lit(column, row) || inside(list, column - x, row - y))) {
                return ::testing::AssertionFailure() << "pixel " << column << "," << row << filled.picture(kWidth, kHeight);
            }
        }
    }
    return ::testing::AssertionSuccess();
}

corners star(int points, int outer, int inner) {
    corners out;
    for (int i = 0; i < points * 2; ++i) {
        const double angle = 3.14159265358979 * i / points - 1.5707963;
        const double r = i % 2 == 0 ? outer : inner;
        out.push_back({static_cast<int16_t>(std::lround(r * std::cos(angle))), static_cast<int16_t>(std::lround(r * std::sin(angle)))});
    }
    return out;
}

}  // namespace

TEST(Polygon, DrawsAnArrowWithADent) {
    static constexpr u8g2gl_point ARROW[] = {{0, 0}, {12, 6}, {0, 12}, {4, 6}};
    panel filled;
    u8g2gl_draw_polygon(filled.display(), 1, 1, ARROW);
    EXPECT_EQ(filled.picture(15, 15), R"(
...............
.##............
..###..........
..#####........
...######......
....#######....
....#########..
.....#########.
....#########..
....#######....
...######......
..#####........
..###..........
.##............
...............
)");
    panel outline;
    u8g2gl_draw_polygon(outline.display(), 1, 1, ARROW, false);
    EXPECT_EQ(outline.picture(15, 15), R"(
...............
.##............
..###..........
..#..##........
...#...##......
....#....##....
....#......##..
.....#.......#.
....#......##..
....#....##....
...#...##......
..#..##........
..###..........
.##............
...............
)");
}

TEST(Polygon, FillsStarsDentsAndCrossings) {
    EXPECT_TRUE(fills_as_it_should(star(5, 30, 12), 50, 31));
    EXPECT_TRUE(fills_as_it_should(star(32, 30, 20), 50, 31));
    EXPECT_TRUE(fills_as_it_should({{0, 0}, {30, 30}, {30, 0}, {0, 30}}, 10, 10));
    EXPECT_TRUE(fills_as_it_should({{0, 0}, {40, 0}, {40, 10}, {30, 10}, {30, 30}, {10, 30}, {10, 10}, {0, 10}}, 20, 9));
}

TEST(Polygon, LeavesWhatIsEnclosedTwiceEmpty) {
    // A five-pointed star drawn in one stroke: its middle is enclosed twice.
    const corners tips = star(5, 30, 30);
    const corners pentagram = {tips[0], tips[4], tips[8], tips[2], tips[6]};
    EXPECT_TRUE(fills_as_it_should(pentagram, 50, 31));
    panel drawn;
    u8g2gl_draw_polygon(drawn.display(), 50, 31, all(pentagram));
    EXPECT_FALSE(drawn.lit(50, 31));
    EXPECT_TRUE(drawn.lit(50, 8));
}

TEST(Polygon, FillsAnyShapeWherever) {
    std::mt19937 random(7);
    for (int round = 0; round < 3000; ++round) {
        corners list;
        const size_t count = 3 + random() % 14;
        for (size_t i = 0; i < count; ++i) {
            list.push_back({static_cast<int16_t>(static_cast<int>(random() % 180) - 60),
                            static_cast<int16_t>(static_cast<int>(random() % 120) - 50)});
        }
        ASSERT_TRUE(fills_as_it_should(list, static_cast<int16_t>(random() % 90), static_cast<int16_t>(random() % 50)))
            << "round " << round;
    }
}

TEST(Polygon, DrawsFlatShapesAsLines) {
    EXPECT_TRUE(fills_as_it_should({{0, 0}, {20, 0}, {9, 0}}, 5, 5));
    EXPECT_TRUE(fills_as_it_should({{0, 0}, {0, 20}, {0, 9}}, 5, 5));
    panel dot;
    u8g2gl_draw_polygon(dot.display(), 5, 5, all({{0, 0}, {0, 0}, {0, 0}}));
    EXPECT_TRUE(dot.lit(5, 5));
}

TEST(Polygon, IsSafeAtTheEndsOfTheRange) {
    // Every combination of the extremes, and one that covers the whole display.
    const corners whole = {{INT16_MIN, INT16_MIN}, {INT16_MAX, INT16_MIN}, {INT16_MAX, INT16_MAX}, {INT16_MIN, INT16_MAX}};
    EXPECT_TRUE(fills_as_it_should(whole, 0, 0));
    for (const int x : {INT16_MIN, 0, INT16_MAX}) {
        for (const int y : {INT16_MIN, 0, INT16_MAX}) {
            panel drawn;
            u8g2gl_draw_polygon(drawn.display(), static_cast<int16_t>(x), static_cast<int16_t>(y), all(whole));
            u8g2gl_draw_polygon(drawn.display(), static_cast<int16_t>(x), static_cast<int16_t>(y), all({{0, 0}, {INT16_MAX, INT16_MIN}, {INT16_MIN, INT16_MAX}}));
        }
    }
    EXPECT_TRUE(fills_as_it_should({{0, INT16_MIN}, {INT16_MAX, INT16_MAX}, {INT16_MIN, INT16_MAX}}, 0, 0));
}

TEST(Polygon, DrawsNothingOffTheDisplayOrWithTooFewCorners) {
    const std::array<uint8_t, kBytes> blank{};
    for (const auto& at : std::vector<std::array<int16_t, 2>>{{200, 5}, {-90, 5}, {5, 100}, {5, -90}}) {
        panel drawn;
        u8g2gl_draw_polygon(drawn.display(), at[0], at[1], all({{0, 0}, {30, 5}, {8, 30}}));
        EXPECT_EQ(drawn.memory(), blank);
    }
    panel drawn;
    const u8g2gl_point two[] = {{0, 0}, {30, 5}, {8, 30}};
    u8g2gl_draw_polygon(drawn.display(), 5, 5, u8g2gl_points(two, 2));
    EXPECT_EQ(drawn.memory(), blank);
}

TEST(Polygon, InvertingFlipsEachPixelOnce) {
    for (const corners& shape : {star(5, 30, 12), corners{{0, 0}, {30, 30}, {30, 0}, {0, 30}}, corners{{0, 0}, {20, 0}, {9, 0}}}) {
        for (const bool filled : {true, false}) {
            panel lit;
            panel flipped;
            u8g2gl_draw_polygon(lit.display(), 40, 31, all(shape), filled);
            for (u8g2gl_invert_scope invert(flipped.display()); invert.next();) {
                u8g2gl_draw_polygon(flipped.display(), 40, 31, all(shape), filled);
            }
            EXPECT_EQ(lit.memory(), flipped.memory());
        }
    }
}
