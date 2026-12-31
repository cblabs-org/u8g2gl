/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_series_fixture.cpp
 *
 * Purpose: Series (design_spec §8.1) through the generated code the CLI's
 *          `series-project` fixture commits: the application's three functions,
 *          a widget that draws one series, two that share one, and a missing
 *          reading.
 *
 * Description: Builds the fixture's committed generated units with the runtime
 *              compiled against real U8G2, and reads each reading back from the
 *              frame: the widget draws column n for reading n. ui_init() runs
 *              once for the program; each test starts by clearing its series.
 *              The CLI suite fails if regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "wd_trace.hpp"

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

    // The one lit row of a column between two rows, or -1 when none is lit;
    // the buffer is vertical_top_lsb.
    int row_lit(int x, int top, int bottom) {
        const uint8_t* buf = display_.getBufferPtr();
        for (int y = top; y < bottom && y < kDisplayHeight; ++y) {
            if (((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0) {
                return y;
            }
        }
        return -1;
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

TEST(SeriesFixture, StartsEmptyAndDrawsNothing) {
    ensure_ui_initialised();
    ui_clear_outside();
    EXPECT_EQ(ui_subject_outside.get_count(), 0);
    EXPECT_EQ(ui_subject_outside.get_length(), 32);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_EQ(shown.row_lit(0, 0, 32), -1);
}

TEST(SeriesFixture, AnAddedReadingIsDrawnByEveryElementBoundToIt) {
    ensure_ui_initialised();
    ui_clear_outside();
    ui_add_outside(0);
    ui_add_outside(310);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    // On its own, 32 rows for 0 to 310; in the panel 1 pixel in, 30 rows for 0
    // to 290, so 310 is drawn at the top. Rows 32 and 63 are the panel's edge.
    EXPECT_EQ(shown.row_lit(0, 0, 32), 31);
    EXPECT_EQ(shown.row_lit(1, 0, 32), 0);
    EXPECT_EQ(shown.row_lit(1, 33, 63), 62);
    EXPECT_EQ(shown.row_lit(2, 33, 63), 33);
}

TEST(SeriesFixture, SettingReplacesEveryReadingAndLeavesAGapForAMissingOne) {
    ensure_ui_initialised();
    ui_add_outside(100);
    const int16_t readings[] = {310, INT16_MIN, 0};
    ui_set_outside(readings, 3);
    EXPECT_EQ(ui_subject_outside.get_count(), 3);
    EXPECT_EQ(ui_subject_outside.get(1), U8G2GL_NO_READING);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_EQ(shown.row_lit(0, 0, 32), 0);
    EXPECT_EQ(shown.row_lit(1, 0, 32), -1);
    EXPECT_EQ(shown.row_lit(2, 0, 32), 31);
}

TEST(SeriesFixture, AFullSeriesDropsItsOldestAndLimitsWhatItsTypeCannotHold) {
    ensure_ui_initialised();
    ui_clear_spectrum();
    for (int reading = 0; reading < 9; ++reading) {
        ui_add_spectrum(reading);
    }
    EXPECT_EQ(ui_subject_spectrum.get_count(), 8);
    EXPECT_EQ(ui_subject_spectrum.get(0), 1);
    ui_add_spectrum(400);
    EXPECT_EQ(ui_subject_spectrum.get(7), 255);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_EQ(shown.row_lit(64 + 7, 0, 32), 0);
}

TEST(SeriesFixture, AChangeMarksTheElementToBeDrawnAgain) {
    ensure_ui_initialised();
    ui_clear_outside();
    ui_home_line.clear_dirty();
    ui_add_outside(5);
    EXPECT_TRUE(ui_home_line.is_dirty());
    ui_home_line.clear_dirty();
    ui_add_outside(5);
    EXPECT_TRUE(ui_home_line.is_dirty()) << "the same reading again moves the others along";
}
