/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_cpp_guide.cpp
 *
 * Purpose: Keeps docs/reference/customising-with-cpp.md true. Every C++ sample
 *          on that page is included here from test/cpp_guide/, where
 *          scripts/extract-cpp-guide.mjs puts it, so a sample that stops
 *          compiling stops this build. Each recipe is then run on the page's
 *          own project, and each limit the page states about that project is
 *          checked, in pixels where the page speaks of what is shown.
 *
 * Description: This file stands in for the reader's sketch: it includes what
 *              the starter sketch includes, in its order, then all the samples
 *              above setup(), as the page says they can be. Three things are
 *              the test's own. `display` is the memory display the Wasm hosts
 *              draw on; millis() and delay() read and move a clock the test
 *              sets; and each loop() is in a namespace, because the page shows
 *              two. ui_handler() draws every frame, as in a sketch.
 *
 *              Three limits are about C++ that must not compile, or bindings
 *              this project has no room for. They are held elsewhere:
 *              test/style_guard/ and test/label_guard/, and test_binding.cpp
 *              and test_generated_fixture.cpp.
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <type_traits>
#include <vector>

#include <Arduino.h>
#include <U8g2lib.h>
#include "src/u8g2gl/generated/u8g2gl_generated_config.h"
#include <u8g2gl.h>
#include "src/u8g2gl/generated/ui.hpp"
#include "samples/gauge_include.inc"
#include "samples/graph_include.inc"
#include "samples/volume_include.inc"

#include "memory_display.h"

// ─── The board: a clock and a display ───────────────────────────────────────

static memory_display s_panel;
static U8G2& display = s_panel.u8g2();
static uint32_t s_now_ms = 0;
static std::vector<std::vector<uint8_t>> s_frames_at_delay;  // the display at the start of each delay()

static std::vector<uint8_t> pixels() {
    return std::vector<uint8_t>(s_panel.buffer(), s_panel.buffer() + s_panel.buffer_size());
}

unsigned long millis() {
    return s_now_ms;
}

void delay(unsigned long ms) {
    s_frames_at_delay.push_back(pixels());
    s_now_ms += static_cast<uint32_t>(ms);
}

static uint32_t now_ms() {
    return static_cast<uint32_t>(millis());
}

// ─── The page's samples, as the sketch would hold them ──────────────────────

#include "samples/fixed_text.inc"
#include "samples/built_text.inc"
#include "samples/read_value.inc"
#include "samples/move.inc"
#include "samples/hide.inc"
#include "samples/screen_functions.inc"
#include "samples/alert.inc"
#include "samples/font_style.inc"
#include "samples/frame_style.inc"
#include "samples/variable_style.inc"
#include "samples/gauge.inc"
#include "samples/graph.inc"
#include "samples/volume.inc"
#include "samples/long_job.inc"
#include "samples/blocking_job.inc"

namespace screens_sketch {
#include "samples/screens_loop.inc"
}
namespace long_job_sketch {
#include "samples/long_job_loop.inc"
}

// ─── Helpers ────────────────────────────────────────────────────────────────

namespace {

// frame
// The display after one ui_handler() call.
std::vector<uint8_t> frame() {
    ui_handler(display);
    return pixels();
}

// lit
// Whether one pixel is set: a byte is eight pixels of a column, top first.
bool lit(const std::vector<uint8_t>& shot, int x, int y) {
    return ((shot[static_cast<size_t>(y / 8 * 128 + x)] >> (y % 8)) & 1) != 0;
}

// count
// How many pixels are set in a box.
int count(const std::vector<uint8_t>& shot, int x, int y, int w, int h) {
    int total = 0;
    for (int row = y; row < y + h; ++row) {
        for (int column = x; column < x + w; ++column) {
            total += lit(shot, column, row) ? 1 : 0;
        }
    }
    return total;
}

// clear_of_frame
// Whether a box has its whole outline lit and nothing lit in the ring of pixels
// just inside it: a frame that stands clear of what it is round.
bool clear_of_frame(const std::vector<uint8_t>& shot, int x, int y, int w, int h) {
    const int outline = 2 * (w + h) - 4;
    const int next = 2 * (w - 2 + h - 2) - 4;
    return count(shot, x, y, w, h) - count(shot, x + 1, y + 1, w - 2, h - 2) == outline &&
           next > 0 && count(shot, x + 1, y + 1, w - 2, h - 2) == count(shot, x + 2, y + 2, w - 4, h - 4);
}

// The boxes of the page's elements, as its XML places them.
int count_reading(const std::vector<uint8_t>& shot) { return count(shot, 0, 18, 60, 12); }
int count_flame(const std::vector<uint8_t>& shot) { return count(shot, 70, 18, 58, 12); }
int count_bar(const std::vector<uint8_t>& shot) { return count(shot, 0, 34, 128, 10); }

// CppGuide
// setup() once, then every test starts from the design as generated. CTest
// runs each test in a process of its own; the reset is for running them all
// in one.
class CppGuide : public ::testing::Test {
protected:
    void SetUp() override {
        static bool booted = false;
        if (!booted) {
            std::string error;
            ASSERT_TRUE(s_panel.setup(U8G2GL_TARGET_WIDTH, U8G2GL_TARGET_HEIGHT, &error)) << error;
            ASSERT_TRUE(ui_display_matches(display));
            u8g2gl_set_tick_cb(now_ms);
            ui_init();
            booted = true;
        }
        job_step = -1;
        ui_main_status.clear_style();
        ui_main_reading.clear_style();
        ui_main_status.set_coords(0, 0, 128, 14);
        ui_main_status.set_text("Ready");
        ui_main_reading.set_text(nullptr);
        ui_main_bar.set_hidden(false);
        ui_main_details.set_disabled(false);
        ui_set_temperature(20);
        ui_set_progress(0);
        ui_set_heating(true);
        ui_set_heating(false);
        u8g2gl_set_active_screen(nullptr);
        u8g2gl_screen_stack_clear();
        u8g2gl_set_active_screen(&ui_screen_main);
        designed_ = frame();
        s_frames_at_delay.clear();
    }

    std::vector<uint8_t> designed_;  // the main screen as designed
};

using CppGuideRecipe = CppGuide;
using CppGuideLimit = CppGuide;

}  // namespace

// ─── The recipes ────────────────────────────────────────────────────────────

TEST_F(CppGuideRecipe, FixedTextIsShown) {
    ui_main_status.set_text("Something else");
    EXPECT_NE(frame(), designed_);
    show_ready();
    EXPECT_EQ(frame(), designed_);
}

TEST_F(CppGuideRecipe, BuiltTextIsShownEveryTimeTheBufferChanges) {
    show_minutes(5);
    EXPECT_STREQ(ui_main_status.get_text(), "5 min left");
    const auto five = frame();
    EXPECT_NE(five, designed_);
    show_minutes(6);
    const auto six = frame();
    EXPECT_NE(six, five);
    show_minutes(5);
    EXPECT_EQ(frame(), five);
}

TEST_F(CppGuideRecipe, WithoutRefreshTextTheLabelDoesNotSeeTheBufferChange) {
    show_minutes(5);
    const auto five = frame();
    snprintf(status_text, sizeof(status_text), "%d min left", 6);
    ui_main_status.set_text(status_text);
    EXPECT_EQ(frame(), five);
    ui_main_status.refresh_text();
    EXPECT_NE(frame(), five);
}

TEST_F(CppGuideRecipe, AButtonTakesTheSameBufferAgain) {
    static char words[8] = "One";
    ui_main_details.set_text(words);
    const auto one = frame();
    strcpy(words, "Two");
    ui_main_details.set_text(words);
    EXPECT_NE(frame(), one);
    ui_main_details.set_text("Details");
    EXPECT_EQ(frame(), designed_);
}

TEST_F(CppGuideRecipe, AValueIsReadBackAsItWasSet) {
    ui_set_temperature(20);
    one_degree_warmer();
    EXPECT_EQ(ui_get_temperature(), 21);
}

TEST_F(CppGuideRecipe, AScreensFunctionsStartAndStopTheReading) {
    ui_set_progress(50);
    start_reading(ui_screen_details);
    EXPECT_TRUE(reading);
    EXPECT_EQ(ui_get_progress(), 0);
    stop_reading(ui_screen_details);
    EXPECT_FALSE(reading);
}

TEST_F(CppGuideRecipe, MovedAndResizedFromTheTopLeftOfTheScreen) {
    make_room_for_icon();
    const auto moved = frame();
    EXPECT_EQ(count(moved, 0, 0, 20, 14), 0);
    EXPECT_EQ(ui_main_status.get_x() + ui_main_status.get_width(), 128);
    for (int x = 0; x < 108; ++x) {
        for (int y = 0; y < 14; ++y) {
            ASSERT_EQ(lit(moved, x + 20, y), lit(designed_, x, y)) << x << "," << y;
        }
    }
    take_whole_width();
    EXPECT_EQ(frame(), designed_);
}

TEST_F(CppGuideRecipe, LockedHidesTheBarAndUnselectsTheButton) {
    set_locked(true);
    const auto locked = frame();
    EXPECT_GT(count_bar(designed_), 0);
    EXPECT_EQ(count_bar(locked), 0);
    // The button was selected, so drawn inverted; now it is drawn plain, and not selectable.
    EXPECT_GT(count(designed_, 0, 50, 60, 14), count(locked, 0, 50, 60, 14));
    EXPECT_GT(count(locked, 0, 50, 60, 14), 0);
    EXPECT_FALSE(ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS));
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_main);
    set_locked(false);
    EXPECT_EQ(count_bar(frame()), count_bar(designed_));
}

TEST_F(CppGuideRecipe, AlertInvertsTheReadingAndComesOff) {
    set_boiler_temperature(80);
    const auto hot = frame();
    EXPECT_TRUE(lit(hot, 59, 29));  // the box's far corner, where no letter reaches
    set_boiler_temperature(80);
    EXPECT_FALSE(ui_screen_main.dirty);  // the style and the value it already has: nothing to draw
    set_boiler_temperature(60);
    const auto cool = frame();
    EXPECT_FALSE(lit(cool, 59, 29));
    EXPECT_GT(count_reading(cool), 0);
    set_boiler_temperature(20);
    EXPECT_EQ(frame(), designed_);
}

// text_height
// The rows a font's letters can reach, from the top of the tallest to the
// bottom of the lowest: what an element must be at least as tall as.
static int text_height(const uint8_t* font) {
    display.setFont(font);
    return display.getAscent() - display.getDescent();
}

TEST_F(CppGuideRecipe, AFontStyleDrawsInTheOtherFontAndItFits) {
    embolden_status();
    EXPECT_NE(frame(), designed_);
    EXPECT_EQ(ui_main_status.get_resolved_style().font, u8g2_font_6x13B_tr);
    EXPECT_LE(text_height(u8g2_font_6x13B_tr), ui_main_status.get_height());
    EXPECT_EQ(text_height(u8g2_font_6x10_tr), 9);  // the page's figure for the design's own font
}

TEST_F(CppGuideRecipe, TheFrameStandsClearOfTheStatusText) {
    frame_status();
    for (const char* words : {"Ready", "Working", "gyjQ|"}) {
        ui_main_status.set_text(words);
        const auto framed = frame();
        EXPECT_TRUE(clear_of_frame(framed, 0, 0, 128, 14)) << words;
        EXPECT_EQ(count(framed, 1, 1, 30, 12), 0) << words;  // centred, so not at the left
        EXPECT_GT(count(framed, 40, 1, 48, 12), 0) << words;
    }
}

TEST_F(CppGuideRecipe, ABorderMakesNoRoomForItself) {
    // What the page warns of: 10 pixels high, the frame touches the letters.
    frame_status();
    ui_main_status.set_coords(0, 0, 128, 10);
    EXPECT_FALSE(clear_of_frame(frame(), 0, 0, 128, 10));
    // And text at the left edge shares the frame's column, padding or no padding.
    static constexpr u8g2gl_style at_left = u8g2gl_style().with_border(1);
    static constexpr u8g2gl_style padded = at_left.with_padding(3);
    ui_main_status.set_coords(0, 0, 128, 14);
    ui_main_status.apply_style(at_left);
    const auto left = frame();
    EXPECT_FALSE(clear_of_frame(left, 0, 0, 128, 14));
    ui_main_status.apply_style(padded);
    EXPECT_EQ(frame(), left);  // a label ignores padding
}

TEST_F(CppGuideRecipe, AVariableStyleShowsOnceAppliedAgain) {
    for (const int celsius : {8, 20, 100}) {
        ui_set_temperature(celsius);
        mark_reading(false, true);
        EXPECT_TRUE(clear_of_frame(frame(), 0, 18, 60, 12)) << celsius;
    }
    const auto framed = frame();
    reading_style.set_invert(true);
    EXPECT_EQ(frame(), framed);  // changed, and not applied: nothing moves
    mark_reading(true, false);
    EXPECT_TRUE(lit(frame(), 58, 28));
    ui_set_temperature(20);
    mark_reading(false, false);
    EXPECT_EQ(frame(), designed_);
}

TEST_F(CppGuideRecipe, TheScreensTakeTurns) {
    for (int turn = 0; turn < 4; ++turn) {
        s_now_ms += 3000;
        screens_sketch::loop();
        EXPECT_EQ(u8g2gl_get_active_screen(), turn % 2 == 0 ? &ui_screen_details : &ui_screen_main) << turn;
    }
    EXPECT_EQ(pixels(), designed_);
}

TEST_F(CppGuideRecipe, JumpingHomeForgetsTheWayBack) {
    u8g2gl_screen_load(&ui_screen_details);
    u8g2gl_set_active_screen(&ui_screen_main);
    u8g2gl_screen_stack_clear();
    EXPECT_FALSE(u8g2gl_screen_back());
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_main);
}

TEST_F(CppGuideRecipe, BackIsRememberedForFourScreens) {
    EXPECT_EQ(U8G2GL_SCREEN_STACK_DEPTH, 4);
}

TEST_F(CppGuideRecipe, TheGaugeDrawsItsLevel) {
    show_tank(75);
    const auto shot = frame();
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_gauge);
    // 75% of the 124 pixels inside the frame and its gap: 93, from x = 2.
    EXPECT_TRUE(lit(shot, 2, 26));
    EXPECT_TRUE(lit(shot, 94, 26));
    EXPECT_FALSE(lit(shot, 95, 26));
    EXPECT_TRUE(lit(shot, 127, 26));
    show_tank(0);
    EXPECT_EQ(count(frame(), 1, 17, 126, 18), 0);
    show_tank(500);
    EXPECT_TRUE(lit(frame(), 125, 26));
}

TEST_F(CppGuideRecipe, TheGraphDrawsEachReading) {
    ui_clear_history();
    show_history();
    const auto drawn = frame();
    // 60 readings end at the right edge, column 123: 20 at column 64, 79 at the end.
    EXPECT_FALSE(lit(drawn, 63, 51));
    EXPECT_TRUE(lit(drawn, 64, 63 - 20 * 49 / 80));
    EXPECT_TRUE(lit(drawn, 123, 63 - 79 * 49 / 80));

    // One more moves the line left; a fault leaves its column empty.
    record_temperature(80);
    record_sensor_fault();
    const auto moved = frame();
    EXPECT_TRUE(lit(moved, 62, 63 - 20 * 49 / 80));
    EXPECT_TRUE(lit(moved, 122, 14));
    for (int y = 14; y < 64; ++y) {
        EXPECT_FALSE(lit(moved, 123, y)) << y;
    }
}

TEST_F(CppGuideRecipe, TheVolumeIsTurnedAfterAPress) {
    u8g2gl_screen_load(&ui_screen_sound);
    const auto selected = frame();
    EXPECT_TRUE(ui_sound_volume.is_focused());
    EXPECT_FALSE(lit(selected, 0, 0));  // selected: inverted

    ui_dispatch(U8G2GL_EVENT_ENCODER_CLICK);
    EXPECT_TRUE(ui_sound_volume.is_adjusting());
    EXPECT_TRUE(lit(frame(), 0, 0));  // adjusting: as it is drawn

    ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    EXPECT_EQ(volume, 6);
    for (int step = 0; step < 6; ++step) {
        ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    }
    EXPECT_EQ(volume, 10);
    EXPECT_TRUE(ui_sound_volume.is_focused());  // turned too far: focus stays
    EXPECT_TRUE(lit(frame(), 125, 7));

    ui_dispatch(U8G2GL_EVENT_ENCODER_CLICK);
    EXPECT_FALSE(ui_sound_volume.is_adjusting());
    EXPECT_EQ(frame().size(), selected.size());
    EXPECT_FALSE(lit(frame(), 0, 0));
    ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    EXPECT_TRUE(ui_sound_done.is_focused());  // turning moves again
    EXPECT_EQ(volume, 10);
}

TEST_F(CppGuideRecipe, ALongJobIsDrawnAsItGoes) {
    start_job();
    int last = 0;
    for (int step = 0; step < 10; ++step) {
        long_job_sketch::loop();
        s_now_ms += 1000;  // time for the bar to reach its value
        const int bar = count_bar(frame());
        EXPECT_GT(bar, last) << step;
        last = bar;
    }
    EXPECT_STREQ(ui_main_status.get_text(), "Done");
    long_job_sketch::loop();
    EXPECT_EQ(s_frames_at_delay.size(), 10u);  // finished: no eleventh part
}

TEST_F(CppGuideRecipe, AJobInOneGoDrawsBetweenItsParts) {
    run_job_in_one_go();
    ASSERT_EQ(s_frames_at_delay.size(), 10u);
    EXPECT_GT(count_bar(s_frames_at_delay[9]), count_bar(s_frames_at_delay[1]));
}

// ─── The limits ─────────────────────────────────────────────────────────────

TEST_F(CppGuideLimit, ASecondAppliedStyleReplacesTheFirst) {
    ui_main_reading.apply_style(ui_style_alert);
    ui_main_reading.apply_style(kFramed);
    EXPECT_FALSE(ui_main_reading.get_resolved_style().invert);
    EXPECT_EQ(ui_main_reading.get_resolved_style().border, 1);
}

TEST_F(CppGuideLimit, SetTextOnABoundLabelShowsNothing) {
    ui_main_reading.set_text("Hello");
    EXPECT_EQ(frame(), designed_);
    ui_set_temperature(21);
    EXPECT_NE(frame(), designed_);
}

TEST_F(CppGuideLimit, HidingFromCppLastsUntilTheConditionsValueChanges) {
    ui_set_heating(true);
    EXPECT_GT(count_flame(frame()), 0);
    ui_main_flame.set_hidden(true);
    EXPECT_EQ(count_flame(frame()), 0);
    ui_set_heating(true);  // not a change
    EXPECT_EQ(count_flame(frame()), 0);
    ui_set_heating(false);
    ui_set_heating(true);
    EXPECT_GT(count_flame(frame()), 0);  // the condition has undone it

    ui_set_heating(false);
    ui_main_flame.set_hidden(false);  // and the other way round
    EXPECT_GT(count_flame(frame()), 0);
}

TEST_F(CppGuideLimit, SetTextKeepsThePointerItIsGiven) {
    static char words[] = "Ready";
    ui_main_status.set_text(words);
    EXPECT_EQ(ui_main_status.get_text(), words);
}

// The list of a screen's elements is constant, and the runtime is given no
// call to change it.
static_assert(std::is_const<std::remove_pointer<decltype(u8g2gl_screen::desc)>::type>::value,
              "a screen's description is constant");

TEST_F(CppGuideLimit, TheSelectedElementIsTheRingsFirstWhenItsScreenLoads) {
    EXPECT_EQ(u8g2gl_get_focused(), &ui_main_details);
}
