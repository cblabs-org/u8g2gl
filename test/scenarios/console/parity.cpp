/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/console/parity.cpp
 * Purpose: The console scenario's C++ pin (W-3 WO3): its committed generated
 *          output, the project the designer built in
 *          designer/e2e/scenarios/console.scenario.ts, compiled for the host,
 *          and its one screen rendered by firmware and by the editor host
 *          from the scene, with the same calls. Its log's lines are the
 *          sample set's one value (project/samples/boot.json).
 * Description: The value is set after the screen is built on both targets,
 *              as the designer applies a sample set after the scene, because
 *              a log does not log the value its subject holds when bound (W-3
 *              ruling 9). The stub logs a draw of the log with the bytes
 *              written to it as the call's text, so the two call logs agree
 *              only if both targets logged the same lines.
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

/** The value the scenario's sample set gives boot_status: three lines. */
const char* const kBootStatus = "one\ntwo\nthree";

// drew_log
// Whether a stub logged a draw of a log whose bytes are exactly `text`.
bool drew_log(const U8G2& display, const char* text) {
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, "drawLog") == 0 && std::strcmp(display.call_log[i].text, text) == 0) {
            return true;
        }
    }
    return false;
}

}  // namespace

TEST(ConsoleScenario, MainScreenLogsTheSampleValueIdentically) {
    // --- Firmware: built at init, then the value, as the device sets it ---
    ui_init();
    ui_set_boot_status(kBootStatus);
    U8G2 firmware;
    ui_screen_main_render(firmware);

    // --- The editor host: built from the scene, then the same value ---
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    ASSERT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_5x7_mf", u8g2_font_5x7_mf);
    ASSERT_TRUE(host->build("main")) << host->error();
    ASSERT_TRUE(host->set_string("boot_status", kBootStatus)) << host->error();
    U8G2 editor;
    ASSERT_TRUE(host->render(editor)) << host->error();

    EXPECT_TRUE(same_call_log(firmware, editor));
    // Not vacuous: the log drew the three lines, with no newline before the first.
    EXPECT_TRUE(drew_log(firmware, kBootStatus));
    EXPECT_TRUE(drew_log(editor, kBootStatus));
}
