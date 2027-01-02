/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_umbrella.cpp
 * Purpose: Holds the umbrella header to its promise: a sketch that includes
 *          only u8g2gl.h reaches every public class and function, compiles
 *          with zero warnings, and needs no other runtime path ([D-23]). This
 *          file includes nothing else from the runtime on purpose, so a public
 *          header left out of the umbrella fails here rather than in a user's
 *          first sketch.
 *
 * Description: One test per area that uses something only that area's header
 *              declares: the base object, the widgets, a subject, a timer, the
 *              draw functions and the version macros.
 */
#include <gtest/gtest.h>
#include "u8g2gl.h"

// The version macros come through the umbrella as well.
static_assert(U8G2GL_VERSION_MAJOR >= 0, "u8g2gl.h must reach core/u8g2gl_version.h");

TEST(Umbrella, ReachesEveryWidget) {
    u8g2gl_label label;
    label.set_text("hello");
    EXPECT_STREQ(label.get_text(), "hello");

    // One of each, so a widget header missing from the umbrella fails to compile.
    u8g2gl_button button;
    u8g2gl_checkbox checkbox;
    u8g2gl_clock clock;
    u8g2gl_gauge gauge;
    u8g2gl_glyph glyph;
    u8g2gl_progress_bar bar;
    u8g2gl_range_bar range_bar;
    u8g2gl_slider slider;
    u8g2gl_spinbox number;
    u8g2gl_radio radio;
    u8g2gl_selector selector;
    u8g2gl_list list;
    u8g2gl_switch toggle;
    u8g2gl_xbm image;
    u8g2gl_obj* all[] = {&label, &button, &checkbox, &clock, &glyph, &bar, &slider, &number,
                         &radio, &selector, &list, &toggle, &image, &gauge, &range_bar};
    for (u8g2gl_obj* obj : all) {
        EXPECT_FALSE(obj->is_hidden());
    }
}

TEST(Umbrella, ReachesTheSubjects) {
    u8g2gl_subject_int_n<1> count(3);
    count.set(4);
    EXPECT_EQ(count.get(), 4);
}

TEST(Umbrella, ReachesTheTimers) {
    int marker = 0;
    u8g2gl_timer timer;
    u8g2gl_timer_init(&timer, nullptr, 100, &marker);
    EXPECT_EQ(u8g2gl_timer_get_user_data(&timer), &marker);
    u8g2gl_timer_delete(&timer);
}

TEST(Umbrella, ReachesTheDrawFunctions) {
    U8G2 display;
    u8g2gl_draw_box(display, 0, 0, 4, 4, true, 0);
    SUCCEED();
}
