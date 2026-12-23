/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/smoke/parity.cpp
 * Purpose: The smoke scenario's C++ pin (S-1 WO1): its committed generated
 *          output, the project the designer built in
 *          designer/e2e/scenarios/smoke.scenario.ts, compiled for the host,
 *          and its one screen rendered by firmware and by the editor host
 *          from the scene, with the same calls. The template for every
 *          scenario's parity.cpp.
 * Description: The values both targets are given are the scenario's sample
 *              set's (project/samples/typical.json), and then an empty string,
 *              so the bound label is compared drawing text and drawing none.
 *              Firmware is set through the generated setter, the host through
 *              its own subjects (a scene carries no values, ui_spec §4.1).
 */
#include <gtest/gtest.h>

#include <memory>

#include "ui.hpp"

#include "U8g2lib.h"
#include "editor_host.h"
#include "scenario_parity.h"
#include "scenario_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"

namespace {

/** The value the scenario's sample set gives greeting. */
const char* const kGreeting = "Hello, Fernbrook";

// set_both
// The generated ui_init() once, then greeting on firmware; a fresh host,
// loaded from the scene, given the font and the same value.
//   greeting — the value
std::unique_ptr<editor_host> set_both(const char* greeting) {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
    ui_set_greeting(greeting);

    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);
    EXPECT_TRUE(host->set_string("greeting", greeting));
    return host;
}

}  // namespace

TEST(SmokeScenario, MainScreenDrawsIdenticallyWithTheSampleValue) {
    std::unique_ptr<editor_host> host = set_both(kGreeting);
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_main_render, *host, "main", firmware, editor));
    // Not vacuous: the bound label drew the sample value, on both targets.
    EXPECT_TRUE(drew_text(firmware, kGreeting));
    EXPECT_TRUE(drew_text(editor, kGreeting));
}

TEST(SmokeScenario, MainScreenDrawsIdenticallyWithAnEmptyGreeting) {
    std::unique_ptr<editor_host> host = set_both("");
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_main_render, *host, "main", firmware, editor));
    EXPECT_FALSE(drew_text(firmware, kGreeting));
}
