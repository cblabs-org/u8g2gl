/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_status_fixture.cpp
 *
 * Purpose: Holds the battery and the signal to what their XML says, through the
 *          CLI's generated code: each bound one follows its subject, and each
 *          other one shows what was written.
 *
 * Description: Builds cli/test/generator/fixtures/status-project/expected with
 *              the runtime compiled against real U8G2.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "binding/u8g2gl_series.h"
#include "widgets/battery/u8g2gl_battery.h"
#include "widgets/signal/u8g2gl_signal.h"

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

TEST(StatusFixture, StartsAsWrittenWithNothingKnown) {
    ensure_ui_initialised();
    // A strength of 0 is WiFi.RSSI() while it is not connected.
    EXPECT_EQ(ui_home_wifi.get_level(), -1);
    EXPECT_EQ(ui_home_mobile.get_level(), 2);
    EXPECT_EQ(ui_home_main.get_value(), -1);
    EXPECT_FALSE(ui_home_main.get_charging());
    EXPECT_EQ(ui_home_fixed.get_level(), 3);
    EXPECT_EQ(ui_home_lost.get_level(), -1);
    EXPECT_EQ(ui_home_spare.get_orientation(), U8G2GL_ORIENTATION_VERTICAL);
    EXPECT_EQ(ui_home_spare.get_low_value(), 10);
    EXPECT_TRUE(ui_home_filling.get_charging());
}

TEST(StatusFixture, FollowsItsSubjects) {
    ensure_ui_initialised();
    ui_set_wifi_strength(-45);
    ui_set_mobile_bars(0);
    ui_set_battery_percent(55);
    ui_set_plugged_in(true);
    EXPECT_EQ(ui_home_wifi.get_level(), 4);
    EXPECT_EQ(ui_home_mobile.get_level(), 0);
    EXPECT_EQ(ui_home_main.get_value(), 55);
    EXPECT_TRUE(ui_home_main.get_charging());
    ui_set_wifi_strength(0);
    ui_set_mobile_bars(U8G2GL_NO_READING);
    EXPECT_EQ(ui_home_wifi.get_level(), -1);
    EXPECT_EQ(ui_home_mobile.get_level(), -1);
}

TEST(StatusFixture, TheStatusBarIsDrawnWhereItWasPlaced) {
    ensure_ui_initialised();
    ui_set_wifi_strength(-45);
    ui_set_mobile_bars(4);
    ui_set_battery_percent(100);
    ui_set_plugged_in(false);
    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    // The tallest bar, the top of the widest arc, and a full battery's middle row.
    EXPECT_EQ(shown.lit(85, 1, 2, 8), 2 * 8);
    EXPECT_EQ(shown.lit(93, 0, 12, 1), 6);
    EXPECT_EQ(shown.lit(111, 4, 16, 1), 14);
    EXPECT_EQ(shown.lit(0, 0, 76, 20), 0);
}
