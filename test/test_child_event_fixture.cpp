/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_child_event_fixture.cpp
 *
 * Purpose: Proves child events work end to end on generated code (design_spec
 *          "Child events for C++ extensions"): a layout + C++ widget's class,
 *          compiled with the CLI's `events-project` goldens, hears the
 *          SCROLL_CYCLE of a label nested in a container of its <view>,
 *          through nothing but the hook every element has and the screen's
 *          own generated tables, ticked by ui_handler() as an application
 *          ticks it. The class's reaction, showing its marker, is checked in
 *          the frame U8G2 itself draws.
 *
 * Description: Builds the fixture's committed generated units with the
 *              widget's class (cli/test/generator/fixtures/events-project/
 *              widgets/wd_ticker/) and the runtime compiled against real
 *              U8G2, as test_hybrid_widgets does. A fake millisecond clock
 *              drives ui_handler(). The CLI suite fails if regenerating the
 *              fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "wd_ticker.hpp"

namespace {

constexpr int kDisplayWidth = 128;

// The fixture's timing: the message fits, so its cycles are its dwells, the
// first ending one initial delay plus one dwell after its first tick.
constexpr uint32_t kInitialDelayMs = 200;
constexpr uint32_t kDwellMs = 300;

// Where the marker is drawn, when it is drawn.
constexpr int kMarkerX = 0;
constexpr int kMarkerY = 16;
constexpr int kMarkerW = 80;
constexpr int kMarkerH = 12;

uint32_t g_now_ms = 0;
uint32_t now_ms() { return g_now_ms; }

// A real U8G2 over a full frame buffer with no hardware behind it, set up as
// test_hybrid_widgets.cpp sets it up (the body of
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

    // Lit pixels in the marker's box: vertical_top_lsb, a byte per column per
    // 8-row page.
    int marker_lit() {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int y = kMarkerY; y < kMarkerY + kMarkerH; ++y) {
            for (int x = kMarkerX; x < kMarkerX + kMarkerW; ++x) {
                count += ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? 1 : 0;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// Runs ui_handler() once per millisecond up to and including @p until_ms.
void run_until(real_display& real, uint32_t until_ms) {
    for (; g_now_ms <= until_ms; ++g_now_ms) {
        ui_handler(real.display());
    }
    --g_now_ms;
}

TEST(ChildEventFixture, TheClassHearsItsNestedLabelsCyclesAndTheFrameShowsIt) {
    // --- Step 1: Boot as an application does ---
    real_display real;
    u8g2gl_set_tick_cb(now_ms);
    g_now_ms = 0;
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_home);
    wd_ticker& ticker = ui_home_ticker;

    // --- Step 2: Before the first dwell ends: nothing heard, no marker ---
    // The first frame measures the message (tick 0 asks for it); the initial
    // delay starts at the tick after.
    run_until(real, kInitialDelayMs + kDwellMs - 1);
    EXPECT_EQ(ticker.cycles(), 0u);
    EXPECT_TRUE(ticker.marker_element()->is_hidden());
    EXPECT_EQ(real.marker_lit(), 0);

    // --- Step 3: The first cycle reaches the class, past the frame container ---
    run_until(real, kInitialDelayMs + kDwellMs + 2);
    EXPECT_EQ(ticker.cycles(), 1u);
    EXPECT_FALSE(ticker.marker_element()->is_hidden());

    // --- Step 4: The marker is drawn in the next frame ---
    run_until(real, kInitialDelayMs + kDwellMs + 3);
    EXPECT_GT(real.marker_lit(), 0);

    // --- Step 5: Every dwell is a cycle ---
    run_until(real, kInitialDelayMs + 4 * kDwellMs + 2);
    EXPECT_EQ(ticker.cycles(), 4u);

    u8g2gl_set_active_screen(nullptr);
    u8g2gl_set_tick_cb(nullptr);
}

}  // namespace
