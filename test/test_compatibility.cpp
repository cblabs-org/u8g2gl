/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_compatibility.cpp
 *
 * Purpose: Holds the runtime to docs/reference/compatibility.md: code an
 *          earlier version generated, and widget classes written for it, still
 *          compile, link and work. Most of that is the build itself, of
 *          test/compatibility/'s committed files against src/ as it is now.
 *
 * Description: Compiling is not enough for a table filled by position: a byte
 *              inserted before another byte compiles and shifts every value
 *              after it. So these tests run what each table drives. Focus moves
 *              in the ring's order, each event reaches its own element with its
 *              own trigger, each screen draws, and a widget's rows, buffer,
 *              binding and overrides are all reached. Real U8G2 draws into
 *              memory (wasm/memory_display.h).
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <string>
#include <vector>

#include <U8g2lib.h>

#include "compatibility/generated/ui.hpp"
#include "compatibility/widgets/wd_panel/wd_panel.hpp"
#include "compatibility/widgets/wd_probe/wd_probe.hpp"
#include "memory_display.h"
#include "u8g2gl.h"

namespace {

/** One call of the project's callback. */
struct callback_call {
    u8g2gl_obj* target;
    u8g2gl_trigger_t trigger;
};

uint32_t s_now_ms = 0;
std::vector<callback_call> s_calls;

uint32_t now_ms() {
    return s_now_ms;
}

/** The project, started once as an application starts it, then put back for each test. */
class Compatibility : public ::testing::Test {
protected:
    void SetUp() override {
        static const bool started = [] {
            u8g2gl_set_tick_cb(now_ms);
            ui_init();
            return true;
        }();
        ASSERT_TRUE(started);
        std::string error;
        ASSERT_TRUE(panel_.setup(U8G2GL_TARGET_WIDTH, U8G2GL_TARGET_HEIGHT, &error)) << error;
        u8g2gl_screen_stack_clear();
        ui_set_level(25);
        ui_set_caption("Ready");
        ui_set_alarm(false);
        s_calls.clear();
    }

    // The display's bytes after one frame of a screen.
    std::vector<uint8_t> frame() {
        s_now_ms += 20;
        u8g2gl_mark_dirty();
        ui_handler(panel_.u8g2());
        return std::vector<uint8_t>(panel_.buffer(), panel_.buffer() + panel_.buffer_size());
    }

    // Whether anything is lit.
    static bool lit(const std::vector<uint8_t>& shot) {
        for (const uint8_t byte : shot) {
            if (byte != 0) {
                return true;
            }
        }
        return false;
    }

    memory_display panel_;
};

}  // namespace

// The callback the project's events name, which ui.hpp declares.
void on_menu(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {
    s_calls.push_back({&target, trigger});
}

TEST_F(Compatibility, EveryScreenDraws) {
    for (u8g2gl_screen* screen : {&ui_screen_menu, &ui_screen_values, &ui_screen_shapes, &ui_screen_widgets}) {
        u8g2gl_set_active_screen(screen);
        EXPECT_TRUE(lit(frame()));
    }
}

TEST_F(Compatibility, TheFocusRingKeepsItsOrderAndWraps) {
    u8g2gl_set_active_screen(&ui_screen_menu);
    const u8g2gl_obj* const order[] = {&ui_menu_open, &ui_menu_armed, &ui_menu_hold, &ui_menu_open};
    for (const u8g2gl_obj* expected : order) {
        EXPECT_EQ(u8g2gl_get_focused(), expected);
        ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    }
    // This one's ring has a single stop and does not wrap.
    u8g2gl_set_active_screen(&ui_screen_widgets);
    EXPECT_EQ(u8g2gl_get_focused(), &ui_widgets_probe);
    EXPECT_FALSE(ui_dispatch(U8G2GL_EVENT_ENCODER_CW));
}

TEST_F(Compatibility, AFocusStyleIsItsOwnStops) {
    u8g2gl_set_active_screen(&ui_screen_menu);
    EXPECT_TRUE(ui_menu_open.get_resolved_style().invert);  // focus_style="selected"
    ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    EXPECT_FALSE(ui_menu_open.get_resolved_style().invert);
    EXPECT_FALSE(ui_menu_armed.get_resolved_style().invert);  // it names none
}

TEST_F(Compatibility, EachEventReachesItsOwnElementAndAction) {
    u8g2gl_set_active_screen(&ui_screen_menu);
    ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);  // the switch toggles, and writes its subject
    EXPECT_TRUE(ui_subject_alarm.get());
    ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    ui_dispatch(U8G2GL_EVENT_BUTTON_LONG_PRESS);

    ASSERT_EQ(s_calls.size(), 3u);
    EXPECT_EQ(s_calls[0].target, &ui_menu_armed);
    EXPECT_EQ(s_calls[0].trigger, U8G2GL_TRIGGER_VALUE_CHANGED);
    EXPECT_EQ(s_calls[1].target, &ui_menu_hold);
    EXPECT_EQ(s_calls[1].trigger, U8G2GL_TRIGGER_PRESS);
    EXPECT_EQ(s_calls[2].target, &ui_menu_hold);
    EXPECT_EQ(s_calls[2].trigger, U8G2GL_TRIGGER_LONG_PRESS);
}

TEST_F(Compatibility, EventsLoadAScreenAndGoBack) {
    u8g2gl_set_active_screen(&ui_screen_menu);
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);  // open: <screen_load_event>
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_values);
    u8g2gl_screen_load(&ui_screen_widgets);
    ui_dispatch(U8G2GL_EVENT_BUTTON_LONG_PRESS);  // probe: <screen_back_event>
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_values);
}

TEST_F(Compatibility, BindingsReachTheBuiltInElements) {
    u8g2gl_set_active_screen(&ui_screen_values);
    ui_set_level(40);
    EXPECT_EQ(ui_values_bar.get_target_value(), 40);
    EXPECT_EQ(ui_values_card.get_x(), 40);
    EXPECT_EQ(ui_values_card.get_width(), 40);
    EXPECT_EQ(ui_values_card.get_height(), 40);
    ui_set_now(3600);
    EXPECT_EQ(ui_values_time.get_time(), 3600u);
    ui_set_level(91);  // past the card's `hidden` condition
    EXPECT_TRUE(ui_values_card.is_hidden());
    ui_set_alarm(true);
    EXPECT_TRUE(ui_values_card.is_disabled());

    const auto before = frame();
    ui_set_caption("Changed");
    EXPECT_NE(frame(), before);
}

TEST_F(Compatibility, AStyleKeepsEveryProperty) {
    const u8g2gl_style& style = ui_style_every;
    EXPECT_EQ(style.font, u8g2_font_6x10_tf);
    EXPECT_EQ(style.draw_color, U8G2GL_COLOR_1);
    EXPECT_FALSE(style.invert);
    EXPECT_EQ(style.padding, 2);
    EXPECT_EQ(style.border, 1);
    EXPECT_EQ(style.get_radius(), 3);
    EXPECT_EQ(style.align, U8G2GL_ALIGN_RIGHT);
    EXPECT_EQ(style.valign, U8G2GL_VALIGN_CENTER);
    EXPECT_EQ(style.font_mode, U8G2GL_FONT_MODE_TRANSPARENT);
    EXPECT_EQ(style.bitmap_mode, U8G2GL_BITMAP_MODE_TRANSPARENT);
    // The element's own border wins over the style's, and the later style's over the earlier.
    EXPECT_EQ(ui_menu_hold.get_resolved_style().border, 2);
    EXPECT_EQ(ui_values_words.get_resolved_style().border, 0);
}

TEST_F(Compatibility, AWidgetClassHasItsRowsBufferAndBinding) {
    u8g2gl_set_active_screen(&ui_screen_widgets);
    EXPECT_TRUE(ui_widgets_probe.has_level_subject());
    ui_set_level(60);
    EXPECT_EQ(ui_widgets_probe.level(), 60);

    ui_widgets_probe_items.begin();
    EXPECT_TRUE(ui_widgets_probe_items.add_row("one", 1));
    EXPECT_TRUE(ui_widgets_probe_items.add_row("two", 20));
    EXPECT_TRUE(ui_widgets_probe_items.add_row("three", 300));
    EXPECT_FALSE(ui_widgets_probe_items.add_row("four", 4000));  // capacity="3"
    ui_widgets_probe_items.commit();
    EXPECT_EQ(ui_widgets_probe.total(), 321);
    EXPECT_EQ(std::string(ui_widgets_probe.row_label(2)), "three");
    EXPECT_EQ(ui_widgets_probe.buffer_size(), 16u);
}

TEST_F(Compatibility, AWidgetClassIsCalledWhereItOverrides) {
    u8g2gl_set_active_screen(&ui_screen_widgets);
    const wd_probe_calls before = ui_widgets_probe.calls();
    frame();
    ui_widgets_probe.render_animation_update(panel_.u8g2(), s_now_ms);
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    ui_set_caption("Words");
    ui_widgets_probe.set_width(50);
    ui_widgets_probe.set_width(60);
    static constexpr u8g2gl_style other_font = u8g2gl_style().with_font(u8g2_font_5x7_tr);
    ui_widgets_probe.apply_style(other_font);
    ui_widgets_probe.clear_style();

    const wd_probe_calls& after = ui_widgets_probe.calls();
    EXPECT_GT(after.ticks, before.ticks);
    EXPECT_GT(after.renders, before.renders);
    EXPECT_EQ(after.updates, before.updates + 1);
    EXPECT_EQ(after.presses, before.presses + 1);
    EXPECT_GT(after.texts, before.texts);
    EXPECT_EQ(after.sizes, before.sizes + 2);
    EXPECT_EQ(after.fonts, before.fonts + 2);
}

TEST_F(Compatibility, ALayoutsClassHearsItsOwnElements) {
    u8g2gl_set_active_screen(&ui_screen_widgets);
    EXPECT_TRUE(ui_widgets_panel.ready());
    EXPECT_EQ(ui_widgets_panel.message_width(), 60);
    const int32_t before = ui_widgets_panel.cycles();
    EXPECT_GE(before, 1);  // start="1"
    for (int i = 0; i < 20; ++i) {
        frame();
    }
    EXPECT_GT(ui_widgets_panel.cycles(), before);
}
