/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_menu_fixture.cpp
 *
 * Purpose: Holds the icon menu and the page dots to what their XML says, through
 *          the CLI's generated code: what a knob does reaches the subject, the
 *          dots and the next screen, and each draws the icons it was given.
 *
 * Description: Builds cli/test/generator/fixtures/menu-project/expected with
 *              the runtime compiled against real U8G2.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "widgets/icon_menu/u8g2gl_icon_menu.h"
#include "widgets/page_dots/u8g2gl_page_dots.h"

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


// The time the runtime is told it is.
uint32_t s_now_ms = 0;

// send
// One event of a knob, and the frame it asks for.
void send(u8g2gl_event_t event, real_display& shown) {
    u8g2gl_dispatch(event);
    ui_handler(shown.display());
}

// start
// Shows a screen from the top of its time.
void start(u8g2gl_screen& screen, real_display& shown) {
    ensure_ui_initialised();
    u8g2gl_set_tick_cb([]() -> uint32_t { return s_now_ms; });
    u8g2gl_set_active_screen(&screen);
    ui_handler(shown.display());
}

}  // namespace

TEST(MenuFixture, TurningAndPressingMovesTheIconsTheDotsAndTheScreen) {
    real_display shown;
    ui_set_page(0);
    start(ui_screen_images, shown);

    // --- Step 1: Alone in its ring it is being chosen from the start, and a turn slides to the next ---
    send(U8G2GL_EVENT_BUTTON_PREV, shown);
    s_now_ms += 75;
    EXPECT_LT(ui_handler(shown.display()), 75u);
    s_now_ms += 75;
    ui_handler(shown.display());
    EXPECT_EQ(ui_subject_page.get(), 0);  // Nothing is chosen yet.

    // --- Step 2: A press writes the subject, which the dots follow, and opens the screen ---
    send(U8G2GL_EVENT_BUTTON_PRESS, shown);
    EXPECT_EQ(ui_subject_page.get(), 3);  // It cycled.
    EXPECT_EQ(ui_images_pages.get_value(), 3);
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_glyphs);
}

TEST(MenuFixture, CaptionsAreTheEnumsNamesAndTheSubjectMovesIt) {
    real_display shown;
    start(ui_screen_glyphs, shown);
    EXPECT_EQ(ui_glyphs_modes.get_value(), static_cast<int32_t>(UI_MODE_LOW));
    const int low = shown.lit(0, 0, 128, 40);
    ui_set_mode(UI_MODE_HIGH);
    ui_handler(shown.display());
    EXPECT_NE(shown.lit(0, 0, 128, 40), low);
    EXPECT_GT(shown.lit(0, 50, 30, 9), 0);
}
