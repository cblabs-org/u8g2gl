/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/greenhouse/parity.cpp
 * Purpose: The greenhouse scenario's C++ pin: its committed generated output,
 *          the eight screens test/footprint/ measures, compiled for the host,
 *          and every screen rendered by firmware and by the editor host from
 *          the scene, with the same calls, under two sets of values.
 * Description: The other scenarios have one to three screens and one font.
 *              This one has seven named styles, four fonts and elements that
 *              share looks, add to them and override them, so it is where a
 *              look worked out by the generator and the same look built up by
 *              the preview would part if they could. Both stubs are the
 *              display's 256×64 and measure text at 6 pixels a glyph.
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

/** One screen: its name in the scene, its generated render function and its title. */
struct Screen {
    const char* name;
    void (*render)(U8G2&);
    const char* title;
};

/** Every screen of the scenario. */
const Screen kScreens[] = {
    {"main", ui_screen_main_render, "Greenhouse 2"},
    {"menu", ui_screen_menu_render, "Menu"},
    {"climate", ui_screen_climate_render, "Climate"},
    {"watering", ui_screen_watering_render, "Watering"},
    {"lighting", ui_screen_lighting_render, "Lighting"},
    {"tanks", ui_screen_tanks_render, "Tanks"},
    {"alarms", ui_screen_alarms_render, "Alarms"},
    {"about", ui_screen_about_render, "About"},
};

/** One int subject, set on both targets. */
struct IntValue {
    const char* subject;
    void (*set_firmware)(int32_t);
    int32_t day;
    int32_t night;
};
const IntValue kInts[] = {
    {"air_temp", ui_set_air_temp, 24, 9},      {"humidity", ui_set_humidity, 61, 88},
    {"soil", ui_set_soil, 43, 40},             {"light", ui_set_light, 52, 0},
    {"target_temp", ui_set_target_temp, 22, 12}, {"vent", ui_set_vent, 35, 0},
    {"water_minutes", ui_set_water_minutes, 25, 25}, {"lamp_level", ui_set_lamp_level, 0, 70},
    {"tank_water", ui_set_tank_water, 82, 15}, {"tank_feed", ui_set_tank_feed, 47, 100},
};

/** One bool subject, set on both targets. */
struct BoolValue {
    const char* subject;
    void (*set_firmware)(bool);
    bool day;
    bool night;
};
const BoolValue kBools[] = {
    {"heater_on", ui_set_heater_on, false, true},
    {"pump_on", ui_set_pump_on, true, false},
    {"lamps_auto", ui_set_lamps_auto, true, false},
    {"alarm_active", ui_set_alarm_active, false, true},
};

/** One string subject, set on both targets. */
struct StringValue {
    const char* subject;
    void (*set_firmware)(const char*);
    const char* day;
    const char* night;
};
const StringValue kStrings[] = {
    {"status", ui_set_status, "Vents opening", "Frost expected before dawn: heater on"},
    {"next_watering", ui_set_next_watering, "Today 18:30", "Tomorrow 06:00"},
    {"alarm_1", ui_set_alarm_1, "", "Water tank low"},
    {"alarm_2", ui_set_alarm_2, "", "Air below 10 deg C"},
    {"alarm_3", ui_set_alarm_3, "", ""},
};

// six_px_per_byte
// 6 pixels a glyph; the scenario's text is ASCII.
int six_px_per_byte(const char* text) {
    return 6 * static_cast<int>(std::strlen(text));
}

// set_both
// The generated ui_init() once, then the values on firmware; a fresh host,
// loaded from the scene, given the fonts and the same values.
//   night — the night's values, not the day's
std::unique_ptr<editor_host> set_both(bool night) {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);
    host->provide_font("u8g2_font_5x7_tr", u8g2_font_5x7_tr);
    host->provide_font("u8g2_font_helvB08_tr", u8g2_font_helvB08_tr);
    host->provide_font("u8g2_font_10x20_tr", u8g2_font_10x20_tr);

    const uint32_t clock = night ? 14400u : 45000u;
    ui_set_clock_time(clock);
    EXPECT_TRUE(host->set_time("clock_time", clock));
    for (const IntValue& entry : kInts) {
        const int32_t value = night ? entry.night : entry.day;
        entry.set_firmware(value);
        EXPECT_TRUE(host->set_int(entry.subject, value)) << entry.subject;
    }
    for (const BoolValue& entry : kBools) {
        const bool value = night ? entry.night : entry.day;
        entry.set_firmware(value);
        EXPECT_TRUE(host->set_bool(entry.subject, value)) << entry.subject;
    }
    for (const StringValue& entry : kStrings) {
        const char* value = night ? entry.night : entry.day;
        entry.set_firmware(value);
        EXPECT_TRUE(host->set_string(entry.subject, value)) << entry.subject;
    }
    return host;
}

// render_screen
// One screen, both ways, into the given stubs; whether they drew the same.
::testing::AssertionResult render_screen(bool night, const Screen& screen, U8G2& firmware, U8G2& editor) {
    std::unique_ptr<editor_host> host = set_both(night);
    for (U8G2* stub : {&firmware, &editor}) {
        stub->display_width_val = 256;
        stub->display_height_val = 64;
        stub->custom_utf8_width = six_px_per_byte;
    }
    return same_screen(screen.render, *host, screen.name, firmware, editor);
}

}  // namespace

TEST(GreenhouseScenario, EveryScreenDrawsIdenticallyByDayAndByNight) {
    for (const bool night : {false, true}) {
        for (const Screen& screen : kScreens) {
            U8G2 firmware;
            U8G2 editor;
            EXPECT_TRUE(render_screen(night, screen, firmware, editor)) << screen.name << (night ? " at night" : " by day");
            // Not vacuous: each screen drew its title.
            EXPECT_TRUE(drew_text(firmware, screen.title)) << screen.name;
            EXPECT_TRUE(drew_text(editor, screen.title)) << screen.name;
        }
    }
}

TEST(GreenhouseScenario, TheHeaterAndTheAlarmFlagFollowTheirSubjects) {
    for (const bool night : {false, true}) {
        U8G2 firmware;
        U8G2 editor;
        ASSERT_TRUE(render_screen(night, kScreens[2], firmware, editor));
        EXPECT_EQ(drew_text(firmware, "On"), night);
        EXPECT_EQ(drew_text(firmware, "Off"), !night);
        U8G2 firmware_alarms;
        U8G2 editor_alarms;
        ASSERT_TRUE(render_screen(night, kScreens[6], firmware_alarms, editor_alarms));
        EXPECT_EQ(drew_text(firmware_alarms, "ACTIVE"), night);
        EXPECT_EQ(drew_text(editor_alarms, "Water tank low"), night);
    }
}
