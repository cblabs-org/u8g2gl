/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_hybrid_data.cpp
 *
 * Purpose: Proves run-time data on a layout + C++ widget end to end on
 *          generated code (design_spec §6.5): the class of a widget with a
 *          <view> and a <data> is handed its own storage, sized from its own
 *          capacity, before on_view_ready(); an application fills it through
 *          the generated facade; and the class reads the rows back and shows
 *          one in its view, in the frame U8G2 itself draws.
 *
 * Description: Builds the CLI's `hybrid-data-project` goldens with the
 *              widget's class (cli/test/generator/fixtures/hybrid-data-project/
 *              widgets/wd_headlines/) and the runtime compiled against real
 *              U8G2, as test_hybrid_widgets does. The cases:
 *              - init order: view attached, setter, rows, on_view_ready();
 *              - filling through the facade, refused past the capacity, and
 *                each instance's storage its own;
 *              - a row rewritten in place reaching the frame.
 *              hybrid-data-golden.test.ts fails if regenerating the fixture
 *              changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "ui.hpp"
#include "wd_headlines.hpp"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

// Where `news` is drawn: its box on the home screen.
constexpr int kNewsX = 0;
constexpr int kNewsY = 0;
constexpr int kNewsW = 120;
constexpr int kNewsH = 12;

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

    // The frame buffer as it stands.
    std::array<uint8_t, kDisplayWidth * kDisplayHeight / 8> frame() {
        std::array<uint8_t, kDisplayWidth * kDisplayHeight / 8> out{};
        std::memcpy(out.data(), display_.getBufferPtr(), out.size());
        return out;
    }

    // Lit pixels in `news`'s box: vertical_top_lsb, a byte per column per
    // 8-row page.
    int news_lit() {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int y = kNewsY; y < kNewsY + kNewsH; ++y) {
            for (int x = kNewsX; x < kNewsX + kNewsW; ++x) {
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

class HybridData : public ::testing::Test {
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
TEST_F(HybridData, InitAttachesTheViewThenCallsTheSetterThenAttachesTheRowsThenOnViewReady) {
    // `news` writes its setter prop: V (members set when it runs), S, R, Y.
    EXPECT_STREQ(ui_home_news.init_order(), "VSRY");
    // `alerts` leaves it at its default, which is not restated: R, Y.
    EXPECT_STREQ(ui_home_alerts.init_order(), "RY");
    // So on_view_ready() already sees each instance's own storage.
    EXPECT_EQ(ui_home_news.capacity_when_ready(), 3u);
    EXPECT_EQ(ui_home_alerts.capacity_when_ready(), 4u);
}

TEST_F(HybridData, TheFacadeFillsTheClassesRowsAndTheClassShowsOneInItsView) {
    real_display real;
    frame(real);
    EXPECT_EQ(real.news_lit(), 0);  // no headlines yet: the label is empty

    // --- Step 1: Fill `news` through its facade, up to its capacity of 3 ---
    ui_home_news_headlines.begin();
    EXPECT_TRUE(ui_home_news_headlines.add_row("Alpha"));
    EXPECT_TRUE(ui_home_news_headlines.add_row("Beta"));
    EXPECT_TRUE(ui_home_news_headlines.add_row("Gamma"));
    EXPECT_FALSE(ui_home_news_headlines.add_row("Delta"));  // past the capacity
    ui_home_news_headlines.commit();

    // --- Step 2: The class reads its rows back, and shows start_index's ---
    wd_headlines& news = ui_home_news;
    ASSERT_EQ(news.headline_count(), 3u);
    EXPECT_STREQ(news.headline(0), "Alpha");
    EXPECT_STREQ(news.headline(2), "Gamma");
    EXPECT_EQ(news.headline(3), nullptr);
    EXPECT_STREQ(news.line_element()->get_text(), "Beta");  // start_index="1"
    frame(real);
    EXPECT_GT(real.news_lit(), 0);

    // --- Step 3: Each instance's storage is its own ---
    wd_headlines& alerts = ui_home_alerts;
    EXPECT_EQ(alerts.headline_count(), 0u);
    ui_home_alerts_headlines.begin();
    for (const char* text : {"One", "Two", "Three", "Four"}) {
        EXPECT_TRUE(ui_home_alerts_headlines.add_row(text));
    }
    ui_home_alerts_headlines.commit();
    EXPECT_EQ(alerts.headline_count(), 4u);
    EXPECT_STREQ(alerts.line_element()->get_text(), "One");  // start_index 0, the default
    EXPECT_STREQ(news.headline(1), "Beta");                  // untouched by the alerts' rows
}

TEST_F(HybridData, ARowRewrittenInPlaceReachesTheFrame) {
    real_display real;
    ui_home_news_headlines.begin();
    ui_home_news_headlines.add_row("Alpha");
    ui_home_news_headlines.add_row("Beta");
    ui_home_news_headlines.commit();
    frame(real);
    const auto before = real.frame();
    const char* shown = ui_home_news.line_element()->get_text();

    // The same row, new text: the label's pointer does not change, so the
    // class tells it with refresh_text(), and the next frame draws it.
    ui_home_news_headlines.begin();
    ui_home_news_headlines.add_row("Alpha");
    ui_home_news_headlines.add_row("A much longer one");
    ui_home_news_headlines.commit();
    EXPECT_EQ(ui_home_news.line_element()->get_text(), shown);
    EXPECT_STREQ(shown, "A much longer one");
    frame(real);
    EXPECT_NE(real.frame(), before);
}

}  // namespace
