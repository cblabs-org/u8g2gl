/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_public_rounded.cpp
 *
 * Purpose: Pins what a C++ widget relies on: u8g2gl_draw_box() and
 *          u8g2gl_draw_frame() round their corners from the radius argument
 *          alone, whether or not anything has called set_radius(). If rounded
 *          drawing ever needs setting up, a widget that only passes a radius
 *          must not quietly get square corners.
 *
 *          An executable of its own, because a set_radius() anywhere in the
 *          process could do that setting up and hide the failure. Nothing here
 *          may call it.
 *
 * Description: Renders a widget that draws with a radius of its own through
 *              the framework, on the host stub, and reads the U8G2 calls made.
 */
#include <gtest/gtest.h>

#include "U8g2lib.h"
#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"

namespace {

// A hand-written widget: a filled rounded box, an outlined one and a frame.
class rounded_widget : public u8g2gl_obj {
public:
    void render(U8G2& display) override {
        u8g2gl_draw_box(display, x_, y_, w_, h_, true, 3);
        u8g2gl_draw_box(display, x_, y_, w_, h_, false, 4);
        u8g2gl_draw_frame(display, x_, y_, w_, h_, 5);
    }
};

}  // namespace

TEST(PublicRoundedDraw, ARadiusArgumentRoundsWithNoSetRadiusAnywhere) {
    U8G2 display;
    rounded_widget widget;
    widget.set_coords(10, 8, 40, 16);
    u8g2gl_obj* const objs[] = {&widget};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};

    u8g2gl_render_object(display, objs, parents, 0);

    EXPECT_EQ(display.draw_rbox_count, 1);
    EXPECT_EQ(display.last_draw_rbox_r, 3);
    EXPECT_EQ(display.draw_rframe_count, 2);
    EXPECT_EQ(display.last_draw_rframe_r, 5);
    EXPECT_EQ(display.draw_box_count, 0);
    EXPECT_EQ(display.draw_frame_count, 0);
}
