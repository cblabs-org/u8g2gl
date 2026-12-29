/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_hybrid_static.cpp
 *
 * Purpose: Proves static children on a layout + C++ widget end to end on
 *          generated code (design_spec §6.5): the class of a widget with a
 *          <view> and an <element> is called once per static child, with its
 *          arguments, after its setters and before on_view_ready(); and the
 *          class lays its view out from those columns, in the frame U8G2
 *          itself draws.
 *
 * Description: Builds the CLI's `hybrid-static-project` goldens with the
 *              widget's class (cli/test/generator/fixtures/hybrid-static-project/
 *              widgets/wd_columns/) and the runtime compiled against real
 *              U8G2, as test_hybrid_data does. The cases:
 *              - init order: view attached, setter, each column, on_view_ready();
 *              - the layout on_view_ready() applies from the columns, a label
 *                with no column hidden;
 *              - that layout in the frame;
 *              - a second ui_init() replacing the columns, never adding to them.
 *              hybrid-static-golden.test.ts fails if regenerating the fixture
 *              changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <cstring>

#include "ui.hpp"
#include "wd_columns.hpp"

namespace {

constexpr int kDisplayWidth = 128;

// Where `pair` is drawn: its row on the home screen.
constexpr int kPairY = 20;
constexpr int kPairH = 12;

uint32_t g_now_ms = 0;
uint32_t now_ms() { return g_now_ms; }

// A real U8G2 over a full frame buffer with no hardware behind it, set up as
// test_hybrid_data.cpp sets it up (the body of
// u8g2_Setup_ssd1306_128x64_noname_f(), copied rather than linked).
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // Lit pixels in `pair`'s row between x0 (inclusive) and x1 (exclusive):
    // vertical_top_lsb, a byte per column per 8-row page.
    int pair_lit(int x0, int x1) {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int y = kPairY; y < kPairY + kPairH; ++y) {
            for (int x = x0; x < x1; ++x) {
                count += ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? 1 : 0;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// Draws one frame as an application's loop does.
void frame(real_display& real) {
    ++g_now_ms;
    ui_handler(real.display());
}

class HybridStatic : public ::testing::Test {
protected:
    void SetUp() override {
        u8g2gl_set_tick_cb(now_ms);
        g_now_ms = 0;
        ui_init();
        u8g2gl_set_active_screen(&ui_screen_home);
    }
    void TearDown() override {
        u8g2gl_set_active_screen(nullptr);
        u8g2gl_set_tick_cb(nullptr);
    }
};

// Each test runs ui_init() again; the class keeps the latest init's calls.
TEST_F(HybridStatic, InitAttachesTheViewThenCallsTheSetterThenEachColumnThenOnViewReady) {
    // `table` writes its setter prop: V (members set when it runs), S, its
    // three columns, Y.
    EXPECT_STREQ(ui_home_table.init_order(), "VSCCCY");
    // `pair` leaves it at its default, which is not restated: two columns, Y.
    EXPECT_STREQ(ui_home_pair.init_order(), "CCY");
    // So on_view_ready() already sees each instance's own columns.
    EXPECT_EQ(ui_home_table.columns_when_ready(), 3u);
    EXPECT_EQ(ui_home_pair.columns_when_ready(), 2u);
}

TEST_F(HybridStatic, OnViewReadyLaysTheViewOutFromTheColumns) {
    // --- Step 1: `table`: 30, 50 and 36 wide, 2 px apart, from its left edge at 0 ---
    const wd_columns& table = ui_home_table;
    ASSERT_NE(table.cell(2), nullptr);
    EXPECT_EQ(table.cell(0)->get_x(), 0);
    EXPECT_EQ(table.cell(0)->get_width(), 30);
    EXPECT_EQ(table.cell(1)->get_x(), 32);
    EXPECT_EQ(table.cell(1)->get_width(), 50);
    EXPECT_EQ(table.cell(2)->get_x(), 84);
    EXPECT_EQ(table.cell(2)->get_width(), 36);
    EXPECT_FALSE(table.cell(2)->is_hidden());

    // --- Step 2: `pair`: two columns, so its third label is hidden ---
    const wd_columns& pair = ui_home_pair;
    EXPECT_EQ(pair.cell(0)->get_x(), 0);
    EXPECT_EQ(pair.cell(0)->get_width(), 40);
    EXPECT_EQ(pair.cell(1)->get_x(), 40);
    EXPECT_EQ(pair.cell(1)->get_width(), 40);
    EXPECT_TRUE(pair.cell(2)->is_hidden());
    // The y is the label's own, as its XML places it.
    EXPECT_EQ(pair.cell(0)->get_y(), kPairY);
}

TEST_F(HybridStatic, TheColumnsLayoutReachesTheFrame) {
    real_display real;
    frame(real);
    // `pair`'s first column is right-aligned in 0–40: "AB" (12 px) ends at
    // its right edge, so nothing is lit at its left and its end is.
    EXPECT_EQ(real.pair_lit(0, 24), 0);
    EXPECT_GT(real.pair_lit(28, 40), 0);
    // Its second is left-aligned from 40: "CD" starts there.
    EXPECT_GT(real.pair_lit(40, 52), 0);
    // Its third label, with no column, is hidden: "EF" is nowhere.
    EXPECT_EQ(real.pair_lit(52, kDisplayWidth), 0);
}

TEST_F(HybridStatic, ASecondInitReplacesTheColumnsAndNeverAddsToThem) {
    ui_init();
    EXPECT_EQ(ui_home_table.column_count(), 3u);
    EXPECT_EQ(ui_home_pair.column_count(), 2u);
    EXPECT_STREQ(ui_home_table.init_order(), "VSCCCY");
    EXPECT_EQ(ui_home_table.cell(2)->get_x(), 84);
}

}  // namespace
