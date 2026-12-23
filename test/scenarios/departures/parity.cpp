/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/departures/parity.cpp
 * Purpose: The departures scenario's C++ pin (S-1 WO2): its committed
 *          generated output, the board the designer built in
 *          designer/e2e/scenarios/departures.scenario.ts, compiled for the
 *          host, and its one screen rendered by firmware and by the editor
 *          host from the scene, with the same calls. The screen holds a
 *          layout widget placed three times, whose labels take their font
 *          from a style, so the parity reaches a composite's expansion and a
 *          style's font as well as plain bound labels and a clock.
 * Description: The values both targets are given are the scenario's sample
 *              set's (project/samples/morning_peak.json), and then every
 *              string empty and the clock at midnight, so each bound element
 *              is compared drawing its text and drawing none. Firmware is set
 *              through the generated setters, the host through its own
 *              subjects (a scene carries no values, ui_spec §4.1).
 *              Both stubs stand in for the board's 256×64 panel (the stub
 *              defaults to 128 wide, which would clip away the right half:
 *              platform, expected time and clock) and measure text at the
 *              6x10 font's 6 pixels a glyph, so the destination overflows and
 *              is shortened with dots, and the expected time is right-aligned
 *              by its width, on both targets as on the device.
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <cstring>
#include <memory>

#include "ui.hpp"

#include "U8g2lib.h"
#include "editor_host.h"
#include "scenario_parity.h"
#include "scenario_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"

namespace {

/** One string subject, its generated setter, and the value the sample set gives it. */
struct StringValue {
    const char* subject;
    void (*set_firmware)(const char*);
    const char* value;
};

/** The clock's value in the sample set: 07:42. */
const uint32_t kClockTime = 7u * 3600u + 42u * 60u;
/** The destination too long for its 23 places, which dots shorten. */
const char* const kLongDestination = "Ashcombe Parkway via Tidmarsh";
/** What dots draws of it: the 20 whole glyphs that fit beside "...", then "...". */
const char* const kShortenedDestination = "Ashcombe Parkway via...";

/** The sample set's strings, as project/samples/morning_peak.json gives them. */
const StringValue kMorningPeak[] = {
    {"station_name", ui_set_station_name, "Fernbrook Junction"},
    {"service_1_time", ui_set_service_1_time, "07:48"},
    {"service_1_destination", ui_set_service_1_destination, "Hollin Cross"},
    {"service_1_platform", ui_set_service_1_platform, "2"},
    {"service_1_expected", ui_set_service_1_expected, "On time"},
    {"service_2_time", ui_set_service_2_time, "07:55"},
    {"service_2_destination", ui_set_service_2_destination, kLongDestination},
    {"service_2_platform", ui_set_service_2_platform, "4"},
    {"service_2_expected", ui_set_service_2_expected, "08:01"},
    {"service_3_time", ui_set_service_3_time, "08:03"},
    {"service_3_destination", ui_set_service_3_destination, "Wrenmoor"},
    {"service_3_platform", ui_set_service_3_platform, "1"},
    {"service_3_expected", ui_set_service_3_expected, "Cancelled"},
    {"message", ui_set_message, "Platform 3 is closed this morning: please use the footbridge."},
};

// six_px_per_byte
// The 6x10 font's advance, 6 pixels a glyph; the scenario's text is ASCII.
int six_px_per_byte(const char* text) {
    return 6 * static_cast<int>(std::strlen(text));
}

// board
// A stub standing in for the board: 256×64, text measured at 6 pixels a glyph.
//   display — the stub
void board(U8G2& display) {
    display.display_width_val = 256;
    display.display_height_val = 64;
    display.custom_utf8_width = six_px_per_byte;
}

// set_both
// The generated ui_init() once, then every subject on firmware; a fresh host,
// loaded from the scene, given the font and the same values.
//   empty — every string empty and the clock at 0, instead of the sample set
std::unique_ptr<editor_host> set_both(bool empty) {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);

    const uint32_t clock = empty ? 0u : kClockTime;
    ui_set_clock_time(clock);
    EXPECT_TRUE(host->set_time("clock_time", clock));
    for (const StringValue& entry : kMorningPeak) {
        const char* value = empty ? "" : entry.value;
        entry.set_firmware(value);
        EXPECT_TRUE(host->set_string(entry.subject, value)) << entry.subject;
    }
    return host;
}

}  // namespace

TEST(DeparturesScenario, MainScreenDrawsIdenticallyWithTheMorningPeak) {
    std::unique_ptr<editor_host> host = set_both(false);
    U8G2 firmware;
    U8G2 editor;
    board(firmware);
    board(editor);
    EXPECT_TRUE(same_screen(ui_screen_main_render, *host, "main", firmware, editor));
    // Not vacuous: the header and each row drew their values, on both targets,
    // the rows' labels in the font their style gives them, the right half of
    // the board included.
    for (const char* text : {"Fernbrook Junction", "Hollin Cross", "Wrenmoor", "On time", "Cancelled", "08:03", "4"}) {
        EXPECT_TRUE(drew_text(firmware, text)) << text;
        EXPECT_TRUE(drew_text(editor, text)) << text;
    }
    // The long destination is shortened with dots, never drawn whole.
    EXPECT_FALSE(drew_text(firmware, kLongDestination));
    EXPECT_TRUE(drew_text(firmware, kShortenedDestination));
    EXPECT_TRUE(drew_text(editor, kShortenedDestination));
}

TEST(DeparturesScenario, MainScreenDrawsIdenticallyWithNothingSet) {
    std::unique_ptr<editor_host> host = set_both(true);
    U8G2 firmware;
    U8G2 editor;
    board(firmware);
    board(editor);
    EXPECT_TRUE(same_screen(ui_screen_main_render, *host, "main", firmware, editor));
    EXPECT_FALSE(drew_text(firmware, "Fernbrook Junction"));
    EXPECT_FALSE(drew_text(firmware, "Cancelled"));
}
