/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_bound_container_fixture.cpp
 *
 * Purpose: Proves, on generated code and in real U8G2 pixels, that a container
 *          whose position is bound may hold children (§7.2, §21 Q-16): setting
 *          the subject moves the container, and every descendant follows by
 *          the same delta — an object, an element drawn without an object, a
 *          nested container and its drawn contents, an anchored element and a
 *          centred one — and a composite instance whose position is bound
 *          carries its view's elements the same way. Nothing new in the
 *          runtime makes this work: a move carries descendants (§7.1), and the
 *          generator builds a bound axis at 0 and places the children there.
 *
 * Description: Builds the CLI's bound-container-project fixture's committed
 *              generated units with the runtime against real U8G2, as
 *              test_container_move_fixture.cpp does. `panel` is built at x 0
 *              and its binding moves it to `panel_x` (4 at boot); `badge` is
 *              built at y 0 and its binding moves it to `badge_y` (30 at
 *              boot). The `nested` screen binds positions inside containers
 *              bound on the same axis, to depth 2, all to panel_x. The CLI
 *              suite fails if regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "widgets/label/u8g2gl_label.h"

namespace {

constexpr int kDisplayWidth = 128;

// Where the subjects start (globals.xml).
constexpr int16_t kPanelX = 4;
constexpr int16_t kBadgeY = 30;

// The panel's fixed y and the badge's fixed x (screen_home.xml).
constexpr int16_t kPanelY = 8;
constexpr int16_t kBadgeX = 80;

// The badge's caption label: object 4 in the screen's table, after the panel,
// its title and inner, and the badge itself. A composite's interior has no
// handle in ui.hpp, so it is read from the table.
constexpr uint8_t kCaptionIndex = 4;

// A real U8G2 over a full frame buffer with no hardware behind it, set up as
// test_container_move_fixture.cpp sets it up.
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
// ui_init() with the subjects at their declared values, and the screen made
// active, as an application boots. Each test boots afresh, so the subjects
// are put back first: an earlier test may have moved them.
void boot() {
    ui_set_panel_x(kPanelX);
    ui_set_badge_y(kBadgeY);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_home);
}

// draw
// One frame, whatever the dirty flag says, so the buffer shows the state now.
void draw(real_display& real) {
    real.display().clearBuffer();
    ui_screen_home.desc->render_fn(real.display());
}

// caption
// The badge's caption label, from the screen's object table.
const u8g2gl_obj& caption() {
    return *ui_screen_home.desc->objs[kCaptionIndex];
}

// expect_panel_at
// Every object of the panel, and every element drawn inside it, at their
// designed offsets from a panel whose left edge is `x`.
//   real — the display, drawn by the caller after the move
//   x    — where the panel's binding put it
void expect_panel_at(real_display& real, int16_t x) {
    // --- Step 1: The objects ---
    EXPECT_EQ(ui_home_panel.get_x(), x);
    EXPECT_EQ(ui_home_panel.get_y(), kPanelY);
    EXPECT_EQ(ui_home_title.get_x(), x + 2);
    EXPECT_EQ(ui_home_title.get_y(), kPanelY + 2);
    EXPECT_EQ(ui_home_inner.get_x(), x + 4);
    EXPECT_EQ(ui_home_inner.get_y(), kPanelY + 18);

    // --- Step 2: The drawn elements, in pixels ---
    EXPECT_EQ(real.lit(x + 2, kPanelY + 14, 40, 1), 40) << "rule, drawn without an object";
    EXPECT_EQ(real.lit(x + 4 + 2, kPanelY + 18 + 2, 4, 4), 16) << "pip, drawn inside the nested container";
    EXPECT_EQ(real.lit(x + 55, kPanelY + 35, 3, 3), 9) << "corner, anchored right and bottom";
    EXPECT_EQ(real.lit(x + 27, kPanelY + 34, 6, 2), 12) << "mid, centred";
}

}  // namespace

TEST(BoundContainerFixture, TheBindingMovesThePanelFromWhereItIsBuiltAndCarriesItsChildren) {
    // Built at x 0, the panel is moved to panel_x when its binding registers,
    // last in init, and the move carries what init placed inside it.
    real_display real;
    boot();
    draw(real);
    expect_panel_at(real, kPanelX);
}

TEST(BoundContainerFixture, SettingTheSubjectMovesThePanelAndEveryDescendantByTheSameDelta) {
    real_display real;
    boot();

    ui_set_panel_x(9);

    draw(real);
    expect_panel_at(real, 9);
    // Columns 6..8: left of the moved panel's border, at x 9.
    EXPECT_EQ(real.lit(kPanelX + 2, kPanelY + 14, 3, 1), 0) << "nothing left where the rule was";
    EXPECT_EQ(real.lit(kPanelX + 55, kPanelY + 35, 3, 3), 0) << "nothing left where the corner was";
}

TEST(BoundContainerFixture, ThePanelFollowsTheSubjectBackAndForth) {
    real_display real;
    boot();

    ui_set_panel_x(0);
    ui_set_panel_x(7);
    ui_set_panel_x(1);

    draw(real);
    expect_panel_at(real, 1);
}

TEST(BoundContainerFixture, ABoundCompositeInstanceCarriesItsViewsElements) {
    real_display real;
    boot();

    // --- Step 1: At boot, the binding has moved the badge to badge_y ---
    EXPECT_EQ(ui_home_badge.get_x(), kBadgeX);
    EXPECT_EQ(ui_home_badge.get_y(), kBadgeY);
    EXPECT_EQ(caption().get_x(), kBadgeX + 2);
    EXPECT_EQ(caption().get_y(), kBadgeY + 2);
    draw(real);
    EXPECT_EQ(real.lit(kBadgeX + 20, kBadgeY + 4, 4, 4), 16) << "the badge's drawn dot";

    // --- Step 2: Set the subject, and the caption and dot follow ---
    ui_set_badge_y(44);
    EXPECT_EQ(ui_home_badge.get_y(), 44);
    EXPECT_EQ(caption().get_y(), 44 + 2);
    EXPECT_EQ(caption().get_x(), kBadgeX + 2) << "a move along y leaves x alone";
    draw(real);
    EXPECT_EQ(real.lit(kBadgeX + 20, 44 + 4, 4, 4), 16);
    EXPECT_EQ(real.lit(kBadgeX + 20, kBadgeY + 4, 4, 4), 0) << "nothing left where the dot was";
}

// --- Position bindings nested on the same axis (the `nested` screen) ---
// Every binding there is to panel_x (s): `outer` at s, `tag` inside it at
// 2s, `middle` at 2s, `leaf` inside middle at 3s (depth 2), and `deep`,
// inside the literal `holder` (20 into middle), at 3s + 20. Each inner
// binding registers after an outer one has moved its container, so it must
// take its origin from that container's corner as it is then (§7.2).

namespace {

// expect_nested_at
// Every object of the nested screen where panel_x = `s` puts it.
void expect_nested_at(int16_t s) {
    EXPECT_EQ(ui_nested_outer.get_x(), s);
    EXPECT_EQ(ui_nested_tag.get_x(), 2 * s) << "depth 1: bound inside a bound container";
    EXPECT_EQ(ui_nested_middle.get_x(), 2 * s);
    EXPECT_EQ(ui_nested_leaf.get_x(), 3 * s) << "depth 2: bound inside a bound container inside a bound container";
    EXPECT_EQ(ui_nested_holder.get_x(), 2 * s + 20);
    EXPECT_EQ(ui_nested_deep.get_x(), 3 * s + 20) << "bound inside a literal container under bound ones";
}

}  // namespace

TEST(BoundContainerFixture, ABoundChildOfABoundContainerTakesItsOriginFromTheMovedContainer) {
    ui_set_panel_x(kPanelX);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_nested);

    // --- Step 1: At boot, panel_x 4: the child is at 8, not 4 ---
    expect_nested_at(kPanelX);

    // --- Step 2: Set 9: the child is at 18, and depth 2 at 27 ---
    ui_set_panel_x(9);
    expect_nested_at(9);

    // --- Step 3: And back down ---
    ui_set_panel_x(1);
    expect_nested_at(1);
}
