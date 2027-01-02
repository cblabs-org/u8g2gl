/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/question/parity.cpp
 * Purpose: The question scenario's C++ pin: its committed generated output,
 *          built by designer/e2e/scenarios/question.scenario.ts, compiled for
 *          the host with the functions tutorial 5 writes, every screen drawn
 *          by firmware and by the editor host with the same calls, and the
 *          question asked and answered both ways.
 * Description: Both are given the sample set's values
 *              (project/samples/typical.json). Both stubs are the display's
 *              128×64 and measure text at 6 pixels a glyph.
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <cstdio>
#include <cstring>

#include "ui.hpp"

#include "U8g2lib.h"
#include "editor/u8g2gl_editor.h"
#include "editor_host.h"
#include "scenario_parity.h"
#include "scenario_u8g2_fonts.h"

/** The screen is opening, as tutorial 5 has it. */
void write_question(u8g2gl_screen&) {
    char text[21];
    std::snprintf(text, sizeof(text), "Give meal %d?", static_cast<int>(ui_get_meals()) + 1);
    ui_set_question(text);
}

/** Yes was pressed, as tutorial 5 has it. */
void on_yes(u8g2gl_obj&, u8g2gl_trigger_t) {
    ui_set_meals(ui_get_meals() + 1);
}

namespace {

// six_px_per_byte
// The 6x10 font's advance, 6 pixels a glyph; the scenario's text is ASCII.
int six_px_per_byte(const char* text) {
    return 6 * static_cast<int>(std::strlen(text));
}

// display
// A stub standing in for the panel: 128×64, text measured at 6 pixels a glyph.
//   stub — the stub
void display(U8G2& stub) {
    stub.display_width_val = 128;
    stub.display_height_val = 64;
    stub.custom_utf8_width = six_px_per_byte;
}

// ensure_ui_initialised
// The generated ui_init(), once.
void ensure_ui_initialised() {
    static bool done = false;
    if (!done) {
        ui_init();
        done = true;
    }
}

// same_on_both
// One screen drawn by firmware and by a fresh host, which builds one screen in
// its life, with the sample set's values; whether the calls were the same.
//   render   — the generated render function
//   name     — the screen's, in the scene
//   firmware — the stub the firmware draws into
::testing::AssertionResult same_on_both(void (*render)(U8G2&), const char* name, U8G2& firmware) {
    editor_host host(ui_editor_registry());
    EXPECT_TRUE(host.load(U8G2GL_SCENARIO_SCENE_PATH)) << host.error();
    host.provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);
    EXPECT_TRUE(host.set_int("meals", 2));
    EXPECT_TRUE(host.set_string("question", "Give meal 3?"));
    U8G2 editor;
    display(firmware);
    display(editor);
    return same_screen(render, host, name, firmware, editor);
}

}  // namespace

TEST(QuestionScenario, EachScreenDrawsIdenticallyWithTheSampleSet) {
    ensure_ui_initialised();
    ui_set_meals(2);
    ui_set_question("Give meal 3?");
    U8G2 main;
    EXPECT_TRUE(same_on_both(ui_screen_main_render, "main", main));
    EXPECT_TRUE(drew_text(main, "Meals today"));
    EXPECT_TRUE(drew_text(main, "2"));
    U8G2 ask;
    EXPECT_TRUE(same_on_both(ui_screen_ask_render, "ask", ask));
    EXPECT_TRUE(drew_text(ask, "Give meal 3?"));
}

TEST(QuestionScenario, AYesCountsAMealAndANoDoesNotAndBothGoBack) {
    ensure_ui_initialised();
    ui_set_meals(2);
    ui_set_question("");
    u8g2gl_set_active_screen(&ui_screen_main);

    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);  // Feed
    ASSERT_EQ(u8g2gl_get_active_screen(), &ui_screen_ask);
    EXPECT_STREQ(ui_get_question(), "Give meal 3?");
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);  // Yes
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_main);
    EXPECT_EQ(ui_get_meals(), 3);

    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    EXPECT_STREQ(ui_get_question(), "Give meal 4?");  // asked again, written again
    ui_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);  // No
    EXPECT_EQ(u8g2gl_get_active_screen(), &ui_screen_main);
    EXPECT_EQ(ui_get_meals(), 3);
}
