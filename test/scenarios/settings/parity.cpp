/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/settings/parity.cpp
 * Purpose: The settings scenario's C++ pin (S-1 WO3): its committed generated
 *          output, the three-screen menu the designer built in
 *          designer/e2e/scenarios/settings.scenario.ts, compiled for the
 *          host, and every screen rendered by firmware and by the editor host
 *          from the scene, with the same calls, under each of its sample sets.
 *          The screens hold what the departures board does not: buttons with
 *          a focus style and events, a progress bar and a switch bound to int
 *          and bool subjects, an enum subject, flag conditions on the enum
 *          and on the bool, a constant in x, a centred title from a style,
 *          and a scrolling credit line.
 * Description: The values both targets are given are the sample sets'
 *              (project/samples/defaults.json and night.json): firmware
 *              through the generated setters, the host through its own
 *              subjects (a scene carries no values, ui_spec §4.1); the enum
 *              by its value's index, as it is held at run time. Under each,
 *              every screen is compared, and the conditions are checked to
 *              have chosen: one units label of the two, and "Manual" only
 *              while the brightness is set by hand. Both stubs are the
 *              display's 128×64 and measure text at the 6x10 font's 6 pixels
 *              a glyph, so the titles are centred by their width on both
 *              targets as on the device.
 *              The Units item's callback is the application's to define
 *              (§12.3); it is defined here, empty, as an application would.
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
#include "u8g2gl/u8g2gl_editor.h"

/** The Units item's press, as an application defines it: nothing to do here. */
void on_units_pressed(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {
    (void)target;
    (void)trigger;
}

namespace {

/** One sample set's values. */
struct SampleSet {
    ui_units_t units;
    int32_t brightness;
    bool auto_brightness;
};

/** project/samples/defaults.json: metric, 70, set by hand. */
const SampleSet kDefaults = {UI_UNITS_METRIC, 70, false};
/** project/samples/night.json: imperial, 20, automatic. */
const SampleSet kNight = {UI_UNITS_IMPERIAL, 20, true};

/** One screen: its name in the scene, its generated render function and its title. */
struct Screen {
    const char* name;
    void (*render)(U8G2&);
    const char* title;
};

/** Every screen of the scenario. */
const Screen kScreens[] = {
    {"main", ui_screen_main_render, "Brightwater"},
    {"brightness", ui_screen_brightness_render, "Brightness"},
    {"about", ui_screen_about_render, "About"},
};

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

// set_both
// The generated ui_init() once, then the set's values on firmware; a fresh
// host, loaded from the scene, given the font and the same values.
//   set — the sample set
std::unique_ptr<editor_host> set_both(const SampleSet& set) {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);

    ui_set_units(set.units);
    ui_set_brightness(set.brightness);
    ui_set_auto_brightness(set.auto_brightness);
    EXPECT_TRUE(host->set_int("units", static_cast<int32_t>(set.units)));
    EXPECT_TRUE(host->set_int("brightness", set.brightness));
    EXPECT_TRUE(host->set_bool("auto_brightness", set.auto_brightness));
    return host;
}

// render_screen
// One screen, both ways, into the given stubs; whether they drew the same.
::testing::AssertionResult render_screen(const SampleSet& set, const Screen& screen, U8G2& firmware, U8G2& editor) {
    std::unique_ptr<editor_host> host = set_both(set);
    display(firmware);
    display(editor);
    return same_screen(screen.render, *host, screen.name, firmware, editor);
}

}  // namespace

TEST(SettingsScenario, EveryScreenDrawsIdenticallyWithEachSampleSet) {
    for (const SampleSet* set : {&kDefaults, &kNight}) {
        for (const Screen& screen : kScreens) {
            U8G2 firmware;
            U8G2 editor;
            EXPECT_TRUE(render_screen(*set, screen, firmware, editor)) << screen.name << (set == &kNight ? " at night" : " by default");
            // Not vacuous: each screen drew its centred title.
            EXPECT_TRUE(drew_text(firmware, screen.title)) << screen.name;
            EXPECT_TRUE(drew_text(editor, screen.title)) << screen.name;
        }
    }
}

TEST(SettingsScenario, TheMenuShowsTheUnitsLabelOfTheEnumsValueOnly) {
    U8G2 firmware;
    U8G2 editor;
    ASSERT_TRUE(render_screen(kDefaults, kScreens[0], firmware, editor));
    for (const char* text : {"Brightwater", "Brightness", "Units", "About", "deg C"}) {
        EXPECT_TRUE(drew_text(firmware, text)) << text;
        EXPECT_TRUE(drew_text(editor, text)) << text;
    }
    EXPECT_FALSE(drew_text(firmware, "deg F"));

    U8G2 firmware_night;
    U8G2 editor_night;
    ASSERT_TRUE(render_screen(kNight, kScreens[0], firmware_night, editor_night));
    EXPECT_TRUE(drew_text(firmware_night, "deg F"));
    EXPECT_TRUE(drew_text(editor_night, "deg F"));
    EXPECT_FALSE(drew_text(firmware_night, "deg C"));
}

TEST(SettingsScenario, ManualIsShownOnlyWhileTheBrightnessIsSetByHand) {
    U8G2 firmware;
    U8G2 editor;
    ASSERT_TRUE(render_screen(kDefaults, kScreens[1], firmware, editor));
    EXPECT_TRUE(drew_text(firmware, "Manual"));
    EXPECT_TRUE(drew_text(editor, "Manual"));

    U8G2 firmware_night;
    U8G2 editor_night;
    ASSERT_TRUE(render_screen(kNight, kScreens[1], firmware_night, editor_night));
    EXPECT_FALSE(drew_text(firmware_night, "Manual"));
    EXPECT_FALSE(drew_text(editor_night, "Manual"));
}

TEST(SettingsScenario, TheAboutScreenDrawsItsVersionAndBack) {
    U8G2 firmware;
    U8G2 editor;
    ASSERT_TRUE(render_screen(kDefaults, kScreens[2], firmware, editor));
    for (const char* text : {"About", "Version 1.4.2", "Back"}) {
        EXPECT_TRUE(drew_text(firmware, text)) << text;
        EXPECT_TRUE(drew_text(editor, text)) << text;
    }
}
