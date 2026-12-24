/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_container_move_fixture.cpp
 *
 * Purpose: Proves, on generated code and in real U8G2 pixels, that a child
 *          stays where it was placed inside its container when the container
 *          moves (§7.2): a layout + C++ class moves a container of its <view>
 *          from on_view_ready() and from tick(), and the container's object,
 *          its element drawn without an object, and a bound one of each all
 *          follow. So does everything inside a widget the application moves
 *          between frames, and inside a container the class moves when the
 *          application commits rows to it through the generated facade, even
 *          while another screen is shown: the facade opens its own screen's
 *          tree.
 *
 * Description: Builds the CLI's container-move-project fixture's committed
 *              generated units with the widget's class
 *              (cli/test/generator/fixtures/container-move-project/widgets/
 *              wd_slider/) and the runtime compiled against real U8G2, as
 *              test_child_event_fixture.cpp does. The tray is designed at
 *              (10, 20); the class moves it to (30, 20) when its view is
 *              ready and on to (30, 28) over its first 8 ticks. The CLI suite
 *              fails if regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "wd_slider.hpp"

namespace {

constexpr int kDisplayWidth = 128;

// Where the class leaves the tray: its designed corner, moved by
// on_view_ready() and then by each of its ticks.
constexpr int16_t kTrayX = 10 + wd_slider::kReadyShift;
constexpr int16_t kTrayY = 20 + wd_slider::kTickSteps;

// A real U8G2 over a full frame buffer with no hardware behind it, set up as
// test_child_event_fixture.cpp sets it up.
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

    // Lit pixels in a box: vertical_top_lsb, a byte per column per 8-row page.
    int lit(int x0, int y0, int w, int h) {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int y = y0; y < y0 + h; ++y) {
            for (int x = x0; x < x0 + w; ++x) {
                count += ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? 1 : 0;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// boot
// ui_init() and the screen made active, as an application boots.
wd_slider& boot() {
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_home);
    return ui_home_slider;
}

// settle
// Enough frames for every tick of the slide, and one more to draw the last.
void settle(real_display& real) {
    for (int frame = 0; frame <= wd_slider::kTickSteps + 1; ++frame) {
        ui_handler(real.display());
    }
}

// draw
// One frame, whatever the dirty flag says, so the buffer shows the state now.
void draw(real_display& real) {
    real.display().clearBuffer();
    ui_screen_home.desc->render_fn(real.display());
}

}  // namespace

TEST(ContainerMoveFixture, OnViewReadyMovesTheTrayAndInitCarriesItsContents) {
    // Init runs before any screen is active: the scope it opens over its own
    // tree is what lets the tray find its contents.
    ui_init();
    const wd_slider& slider = ui_home_slider;
    EXPECT_EQ(slider.tray_element()->get_x(), kTrayX);
    EXPECT_EQ(slider.tray_element()->get_y(), 20);
    EXPECT_EQ(slider.tag_element()->get_x(), kTrayX + 2);
    EXPECT_EQ(slider.tag_element()->get_y(), 22);
    EXPECT_EQ(slider.pip_element()->get_x(), kTrayX + 30);  // dot_x is 30, inside the tray
}

TEST(ContainerMoveFixture, TickMovesTheTrayAndEveryContentIsDrawnInItsPlace) {
    real_display real;
    const wd_slider& slider = boot();
    settle(real);

    // --- Step 1: The objects were carried ---
    EXPECT_EQ(slider.tray_element()->get_x(), kTrayX);
    EXPECT_EQ(slider.tray_element()->get_y(), kTrayY);
    EXPECT_EQ(slider.tag_element()->get_x(), kTrayX + 2);
    EXPECT_EQ(slider.tag_element()->get_y(), kTrayY + 2);
    EXPECT_EQ(slider.pip_element()->get_y(), kTrayY + 2);

    // --- Step 2: The drawn mark and the bound drawn dot follow, in pixels ---
    draw(real);
    EXPECT_EQ(real.lit(kTrayX + 2, kTrayY + 15, 20, 1), 20) << "the mark, 20 wide, in the moved tray";
    EXPECT_EQ(real.lit(12, 35, 18, 1), 0) << "nothing left where the mark was designed";
    EXPECT_EQ(real.lit(kTrayX + 30, kTrayY + 13, 3, 3), 9) << "the dot at dot_x inside the moved tray";
}

TEST(ContainerMoveFixture, BoundElementsStayRelativeToTheMovedTrayWhenTheirSubjectChanges) {
    real_display real;
    const wd_slider& slider = boot();
    settle(real);

    ui_subject_dot_x.set(5);

    EXPECT_EQ(slider.pip_element()->get_x(), kTrayX + 5) << "the object, from the tray's new corner";
    draw(real);
    EXPECT_EQ(real.lit(kTrayX + 5, kTrayY + 13, 3, 3), 9) << "the drawn dot, from the tray's new corner";
    EXPECT_EQ(real.lit(kTrayX + 30, kTrayY + 13, 3, 3), 0);
}

TEST(ContainerMoveFixture, TheApplicationMovingTheWidgetCarriesTheNestedTrayAndItsContents) {
    real_display real;
    wd_slider& slider = boot();
    settle(real);

    slider.set_x(0);  // between frames, 10 left: the active screen's tree

    EXPECT_EQ(slider.tray_element()->get_x(), kTrayX - 10);
    EXPECT_EQ(slider.tag_element()->get_x(), kTrayX - 8);
    EXPECT_EQ(slider.pip_element()->get_x(), kTrayX - 10 + 30);
    draw(real);
    EXPECT_EQ(real.lit(kTrayX - 8, kTrayY + 15, 20, 1), 20);
    EXPECT_EQ(real.lit(kTrayX - 10 + 30, kTrayY + 13, 3, 3), 9);

    ui_subject_dot_x.set(6);  // and a bound value still lands inside the tray
    EXPECT_EQ(slider.pip_element()->get_x(), kTrayX - 10 + 6);
}

TEST(ContainerMoveFixture, CommittingRowsToAScreenNotShownCarriesTheTraysContents) {
    real_display real;
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_away);  // home is not the active screen
    const wd_slider& slider = ui_home_slider;
    const int16_t tray_x = slider.tray_element()->get_x();

    // --- Step 1: The application fills home's slider through its facade ---
    ui_home_slider_shifts.begin();
    ASSERT_TRUE(ui_home_slider_shifts.add_row(3));
    ASSERT_TRUE(ui_home_slider_shifts.add_row(4));
    ui_home_slider_shifts.commit();

    // --- Step 2: The tray moved 7 right, and its contents with it ---
    EXPECT_EQ(slider.tray_element()->get_x(), tray_x + 7);
    EXPECT_EQ(slider.tag_element()->get_x(), tray_x + 7 + 2);
    EXPECT_EQ(slider.pip_element()->get_x(), tray_x + 7 + 30);
    EXPECT_EQ(u8g2gl_event_scope::current(), nullptr) << "the facade's scope is closed after the call";

    // --- Step 3: Shown later, the drawn mark is in the moved tray too ---
    u8g2gl_set_active_screen(&ui_screen_home);
    draw(real);
    EXPECT_EQ(real.lit(tray_x + 7 + 2, 20 + 15, 20, 1), 20);
}

TEST(ContainerMoveFixture, ACommitInsideAnotherScreensScopeStillCarriesTheTraysContents) {
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_away);
    const wd_slider& slider = ui_home_slider;
    const int16_t tray_x = slider.tray_element()->get_x();

    // The application is inside away's tree (as a handler on away would be):
    // the facade's own scope replaces it for the call, and gives it back.
    const u8g2gl_event_scope away(&ui_screen_away);
    ui_home_slider_shifts.begin();
    ASSERT_TRUE(ui_home_slider_shifts.add_row(5));
    ui_home_slider_shifts.commit();

    EXPECT_EQ(slider.tray_element()->get_x(), tray_x + 5);
    EXPECT_EQ(slider.tag_element()->get_x(), tray_x + 5 + 2);
    EXPECT_EQ(slider.pip_element()->get_x(), tray_x + 5 + 30);
    EXPECT_EQ(u8g2gl_event_scope::current(), &away) << "away's scope is back after the call";
}
