/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_fixture.cpp
 * Purpose: Which class each label of a generated project is, in firmware
 *          (design_spec §6.3): the types a caller sees through ui.hpp, and that
 *          each draws. The editor's half is test_label_fixture_editor.cpp; it
 *          cannot be this program, because a widget's generated base differs
 *          between the two targets.
 *
 * Description: test/label_classes/'s committed firmware units, compiled as a
 *              sketch would. The types are static assertions: a class chosen
 *              wrongly fails the build.
 */
#include <gtest/gtest.h>

#include <type_traits>

#include "ui.hpp"

#include "U8g2lib.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "widgets/label/u8g2gl_turned_label.h"
#include "widgets/label/u8g2gl_turned_scroll_label.h"
#include "widgets/label/u8g2gl_wrap_label.h"
#include "wd_news.hpp"
#include "wd_plate.hpp"
#include "wd_still.hpp"
#include "wd_tape.hpp"

// --- A label is the class its long_mode needs ---
static_assert(std::is_same_v<decltype(ui_labels_clipped), u8g2gl_label&>);
static_assert(std::is_same_v<decltype(ui_labels_dotted), u8g2gl_label&>);
static_assert(std::is_same_v<decltype(ui_labels_scrolled), u8g2gl_scroll_label&>);
static_assert(std::is_same_v<decltype(ui_labels_circled), u8g2gl_scroll_label&>);
static_assert(std::is_same_v<decltype(ui_labels_side), u8g2gl_turned_label&>);
static_assert(std::is_same_v<decltype(ui_labels_wide), u8g2gl_turned_scroll_label&>);
static_assert(std::is_same_v<decltype(ui_labels_wrapped), u8g2gl_wrap_label&>);

// --- A widget extending it has the base its instances need, or its author's ---
static_assert(std::is_base_of_v<u8g2gl_label, wd_still> && !std::is_base_of_v<u8g2gl_scroll_label, wd_still>);
static_assert(std::is_base_of_v<u8g2gl_scroll_label, wd_news>);
static_assert(!std::is_base_of_v<u8g2gl_scroll_label, wd_plate>);
static_assert(std::is_base_of_v<u8g2gl_scroll_label, wd_tape>);

TEST(LabelFixture, EveryLabelDrawsAndOnlyTheScrollingOnesAskForTicks) {
    ui_init();
    U8G2 display;
    display.utf8_width_val = 200;  // Every text overflows its box
    ui_screen_labels_render(display);
    EXPECT_GE(display.draw_utf8_count, 9);

    // The speed written on a scrolling label reached it.
    EXPECT_EQ(ui_labels_scrolled.get_scroll_px_per_sec(), 40);
    EXPECT_EQ(ui_labels_news.get_scroll_px_per_sec(), 40);
    EXPECT_EQ(ui_labels_tape.get_scroll_px_per_sec(), 40);

    EXPECT_EQ(ui_labels_side.get_rotation(), 270);
    EXPECT_EQ(ui_labels_wide.get_scale(), 2);
    EXPECT_EQ(ui_labels_wrapped.get_long_mode(), U8G2GL_LONG_WRAP);
    EXPECT_EQ(ui_labels_wrapped.get_line_spacing(), 1);
    EXPECT_EQ(ui_labels_wrapped.get_max_lines(), 2);
    EXPECT_STREQ(ui_labels_wrapped.get_text(), "Two words\nand a line");

    EXPECT_EQ(ui_labels_side.tick(0), U8G2GL_IDLE);
    EXPECT_NE(ui_labels_wide.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_labels_wrapped.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_labels_clipped.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_labels_dotted.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_labels_still.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(ui_labels_plate.tick(0), U8G2GL_IDLE);
    EXPECT_NE(ui_labels_scrolled.tick(0), U8G2GL_IDLE);
    EXPECT_NE(ui_labels_circled.tick(0), U8G2GL_IDLE);
    EXPECT_NE(ui_labels_news.tick(0), U8G2GL_IDLE);
    EXPECT_NE(ui_labels_tape.tick(0), U8G2GL_IDLE);
}
