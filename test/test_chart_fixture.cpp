/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_chart_fixture.cpp
 *
 * Purpose: The chart as its XML generates it: each is the kind, on the scale and
 *          with the parts its attributes say, and is fed by the three functions
 *          of the series it is bound to.
 *
 * Description: Compiles the CLI's chart-project fixture against real U8G2.
 *              test_chart.cpp holds what each kind draws; this holds the way
 *              there from the XML.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "widgets/chart/u8g2gl_peak_chart.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it,
// as test_hybrid_widgets.cpp builds it.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // How many pixels are lit in a part of the display.
    int lit(int x, int y, int width, int height) {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int row = y; row < y + height && row < kDisplayHeight; ++row) {
            for (int column = x; column < x + width; ++column) {
                count += (buf[(row / 8) * kDisplayWidth + column] >> (row % 8)) & 1;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// ensure_ui_initialised
// Runs the generated ui_init() exactly once: it binds into pools sized for one
// run.
void ensure_ui_initialised() {
    static bool done = false;
    if (!done) {
        ui_init();
        done = true;
    }
}

}  // namespace

TEST(ChartFixture, WithNoReadingsOnlyNumbersAndGridAreDrawn) {
    ensure_ui_initialised();
    ui_clear_outside();
    ui_clear_heartbeat();
    ui_clear_bands();
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    // 10.0 at the top, one dotted line halfway, and nothing at the far right edge
    // of the top row but the dots.
    EXPECT_GT(shown.lit(0, 0, 16, 6), 0);
    EXPECT_GT(shown.lit(20, 14, 44, 4), 5);
    EXPECT_EQ(shown.lit(20, 0, 44, 14), 0);
    EXPECT_EQ(shown.lit(64, 0, 64, 32), 0);
    EXPECT_EQ(shown.lit(0, 32, 96, 32), 0);
    EXPECT_GT(shown.lit(96, 32, 32, 32), 0);
}

TEST(ChartFixture, EachKindDrawsTheSeriesItIsBoundTo) {
    ensure_ui_initialised();
    for (int i = 0; i < 24; ++i) {
        ui_add_outside(170 + 3 * i);
    }
    for (int i = 0; i < 50; ++i) {
        ui_add_heartbeat(0);
    }
    const uint8_t bands[] = {255, 0, 128, 0, 0, 0, 0, 255};
    ui_set_bands(bands, 8);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    // The line rises from the bottom left to the top right of what the numbers leave.
    EXPECT_GT(shown.lit(18, 16, 20, 16), 0);
    EXPECT_GT(shown.lit(60, 0, 4, 8), 0);
    EXPECT_EQ(shown.lit(60, 20, 4, 12), 0);
    // Half the trace, in the middle of its scale.
    EXPECT_GT(shown.lit(64, 14, 31, 4), 25);
    EXPECT_EQ(shown.lit(97, 0, 31, 32), 0);
    // A full bar at each end.
    EXPECT_EQ(shown.lit(0, 32, 5, 32), 5 * 32);
    EXPECT_EQ(shown.lit(58, 32, 6, 32), 6 * 32);
    EXPECT_EQ(shown.lit(25, 32, 32, 32), 0);
    // Bars on an automatic scale stand on zero, so the lowest is still high.
    EXPECT_GT(shown.lit(64, 50, 32, 14), 24 * 14 / 2);
}

TEST(ChartFixture, PeakMarksHaveMemoryAndFall) {
    ensure_ui_initialised();
    const uint8_t loud[] = {255, 255, 255, 255, 255, 255, 255, 255};
    const uint8_t quiet[] = {0, 0, 0, 0, 0, 0, 0, 0};
    real_display shown;
    ui_set_bands(loud, 8);
    ui_screen_home.desc->render_fn(shown.display());
    ui_set_bands(quiet, 8);
    shown.display().clearBuffer();
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_EQ(shown.lit(0, 32, 64, 1), 64 - 7 * 2);
    EXPECT_EQ(shown.lit(0, 33, 64, 31), 0);

    // --- 40 pixels a second, and 32 to fall ---
    ui_home_levels.tick(0);
    EXPECT_NE(ui_home_levels.tick(500), U8G2GL_IDLE);
    EXPECT_EQ(ui_home_levels.tick(1500), U8G2GL_IDLE);
    shown.display().clearBuffer();
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_EQ(shown.lit(0, 32, 64, 32), 0);
}
