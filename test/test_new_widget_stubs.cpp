/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_new_widget_stubs.cpp
 *
 * Purpose: Proves a widget the designer's New widget… creates builds and runs
 *          as written, with no edits (ui_spec §7.2): the layout + C++ stub
 *          derives from its generated base and the C++ stub from u8g2gl_obj,
 *          both compile against the generated code, each instance is its own
 *          class, and a frame draws and ticks with every hook still empty.
 *
 * Description: Builds the CLI's `new-widget-project` fixture — whose widget
 *              files the designer's unit suite holds to exactly what New
 *              widget… writes — from its committed generated units and its
 *              unedited stubs, with the runtime compiled against real U8G2,
 *              as test_hybrid_widgets.cpp does. The CLI suite fails if
 *              regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "wd_new_cpp.hpp"
#include "wd_new_hybrid.hpp"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

// The object table's indices, as ui_screen_home.cpp emits them.
constexpr uint8_t kHybrid = 1;
constexpr uint8_t kCpp = 2;

// A real U8G2 over a full frame buffer with no hardware behind it, as
// test_hybrid_widgets.cpp builds it.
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

    // Lit pixels in the whole frame.
    int lit() {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int i = 0; i < kDisplayWidth * kDisplayHeight / 8; ++i) {
            for (uint8_t byte = buf[i]; byte != 0; byte >>= 1) count += byte & 1;
        }
        return count;
    }

private:
    U8G2 display_;
};

}  // namespace

TEST(NewWidgetStubs, EachInstanceIsItsOwnClassAndAFrameDrawsAndTicksAsWritten) {
    ui_init();
    u8g2gl_obj* const* objs = ui_screen_home.desc->objs;
    EXPECT_EQ(objs[kHybrid], static_cast<u8g2gl_obj*>(&ui_home_hybrid_1));
    EXPECT_EQ(objs[kCpp], static_cast<u8g2gl_obj*>(&ui_home_cpp_1));

    // Every hook is empty: nothing animates, and nothing is drawn.
    EXPECT_EQ(ui_home_hybrid_1.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_home_cpp_1.tick(0), U8G2GL_IDLE);
    real_display real;
    ui_screen_home.desc->render_fn(real.display());
    EXPECT_EQ(real.lit(), 0);
}
