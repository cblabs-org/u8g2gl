/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_arc_boxes.cpp
 *
 * Purpose: Keeps the true pixel boxes of u8g2gl_draw_arc() as a table the CLI
 *          is held to. The validator bounds-checks an arc by what it draws
 *          (§7.2), computed by an integer port of U8G2's u8g2_draw_arc
 *          (cli/src/core/resolver/arc-extent.ts). A port can drift from the C
 *          it copies, and a U8G2 bump can move a pixel; either way the CLI
 *          would accept an arc that draws off its container, or refuse one
 *          that does not. So this measures the real thing and the CLI test
 *          (cli/test/resolver/arc-extent.test.ts) compares the port with it.
 *
 * Description: Draws every sweep of a grid — radii, thicknesses and start and
 *              end angles, chosen at and either side of the quarters and of
 *              U8G2's angle steps — through u8g2gl_draw_arc() into a real
 *              128x64 buffer, and writes each box of lit pixels, as offsets
 *              from the centre, in the committed table's exact text. The test
 *              fails when the text differs. With U8G2GL_WRITE_ARC_BOXES=1 in the
 *              environment it rewrites the table instead, for a deliberate U8G2
 *              bump; the diff then shows every pixel that moved.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>

#include "draw/u8g2gl_draw.h"

#ifndef U8G2GL_ARC_BOXES_PATH
#error "U8G2GL_ARC_BOXES_PATH must name the committed table (test/CMakeLists.txt)"
#endif

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr int kCx = 64;  // room for radius 31 on every side
constexpr int kCy = 32;

// The grid. Radii small and large, a thin and a thick arc (thicker than the
// smallest radii, so the clamp is in the table too), and angles at each
// quarter and one degree either side, plus 1 and 2: U8G2's step is ~1.4°.
const int kRadii[] = {1, 2, 3, 5, 8, 13, 20, 31};
const int kWidths[] = {1, 4};
const int kAngles[] = {0, 1, 2, 44, 45, 46, 89, 90, 91, 135, 180, 269, 270, 315, 359, 360};

// arc_box_display
// A real U8G2 over memory this test owns, cleared per arc.
class arc_box_display {
public:
    arc_box_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty,
                          u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), kHeight / 8, u8g2_ll_hvline_vertical_top_lsb,
                         U8G2_R0);
        u8g2_InitDisplay(u8g2);
    }

    // box_line
    // Draws one arc and returns its table line: `[r, w, start, end, minX,
    // maxX, minY, maxY]`, or `[r, w, start, end]` when nothing is lit.
    std::string box_line(int radius, int width, int start, int end) {
        // --- Step 1: Draw the arc alone ---
        display_.clearBuffer();
        u8g2gl_draw_arc(display_, kCx, kCy, static_cast<int16_t>(radius),
                        static_cast<int16_t>(start), static_cast<int16_t>(end),
                        static_cast<int16_t>(width));

        // --- Step 2: The box of lit pixels, relative to the centre ---
        bool any = false;
        int min_x = 0, max_x = 0, min_y = 0, max_y = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                if (!pixel(x, y)) {
                    continue;
                }
                const int dx = x - kCx;
                const int dy = y - kCy;
                if (!any) {
                    min_x = max_x = dx;
                    min_y = max_y = dy;
                    any = true;
                }
                min_x = dx < min_x ? dx : min_x;
                max_x = dx > max_x ? dx : max_x;
                min_y = dy < min_y ? dy : min_y;
                max_y = dy > max_y ? dy : max_y;
            }
        }

        // --- Step 3: Spell the line ---
        std::ostringstream line;
        line << '[' << radius << ", " << width << ", " << start << ", " << end;
        if (any) {
            line << ", " << min_x << ", " << max_x << ", " << min_y << ", " << max_y;
        }
        line << ']';
        return line.str();
    }

private:
    bool pixel(int x, int y) const {
        return ((memory_[static_cast<size_t>((y / 8) * kWidth + x)] >> (y % 8)) & 1) != 0;
    }

    std::array<uint8_t, kWidth * kHeight / 8> memory_{};
    U8G2 display_;
};

// table_text
// The whole table, in the committed file's exact text.
std::string table_text() {
    arc_box_display real;
    std::ostringstream out;
    out << "{\n"
        << "  \"about\": \"Pixel boxes u8g2gl_draw_arc() sets in real U8G2 (extern/u8g2), as offsets "
           "from the centre: [radius, arc_width, start_angle, end_angle, minX, maxX, minY, maxY], "
           "or the first four alone when nothing is drawn. Written by test/test_arc_boxes.cpp "
           "(U8G2GL_WRITE_ARC_BOXES=1); read by cli/test/resolver/arc-extent.test.ts.\",\n"
        << "  \"boxes\": [\n";
    bool first = true;
    for (int radius : kRadii) {
        for (int width : kWidths) {
            for (int start : kAngles) {
                for (int end : kAngles) {
                    out << (first ? "" : ",\n") << "    " << real.box_line(radius, width, start, end);
                    first = false;
                }
            }
        }
    }
    out << "\n  ]\n}\n";
    return out.str();
}

}  // namespace

TEST(RealU8g2ArcBoxes, CommittedTableMatchesRealU8g2) {
    const std::string actual = table_text();
    const char* write = std::getenv("U8G2GL_WRITE_ARC_BOXES");
    if (write != nullptr && std::string(write) == "1") {
        std::ofstream(U8G2GL_ARC_BOXES_PATH, std::ios::binary) << actual;
        GTEST_SKIP() << "rewrote " << U8G2GL_ARC_BOXES_PATH;
    }
    std::ifstream file(U8G2GL_ARC_BOXES_PATH, std::ios::binary);
    ASSERT_TRUE(file.good()) << "missing " << U8G2GL_ARC_BOXES_PATH
                             << "; run once with U8G2GL_WRITE_ARC_BOXES=1";
    std::ostringstream committed;
    committed << file.rdbuf();
    EXPECT_EQ(committed.str(), actual)
        << "U8G2's arc pixels no longer match the committed table. If U8G2 was bumped on purpose, "
           "rerun with U8G2GL_WRITE_ARC_BOXES=1 and review the diff; the CLI's port must then follow.";
}
