/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/hybrid/parity.cpp
 * Purpose: The hybrid scenario's C++ pin (S-1 WO4): its committed generated
 *          output, the greenhouse zone list the designer built in
 *          designer/e2e/scenarios/hybrid.scenario.ts, compiled for the host
 *          with the widget's own class (project/widgets/wd_zone_list/), and
 *          the screen rendered by firmware and by the editor host from the
 *          scene, with the same calls: first with the zones just given, and
 *          again once the header's dwell has ended and the class has turned
 *          the page from on_child_event(). The class runs on both: its
 *          on_view_ready() lays the slots out in the instance's two
 *          <column>s, and its rows are filled through its own begin(),
 *          add_zone() and commit().
 * Description: The zones are the `spring` sample set's
 *              (project/samples/spring.json): firmware takes them through
 *              the generated facade, ui_main_zone_list_1_zones; the host
 *              through the class itself, the instance the scene builds second
 *              (after the title), since a scene carries no rows (ui_spec
 *              §4.1). Time runs on both in whole milliseconds: firmware
 *              through ui_handler() on a fake clock, the host through its
 *              tick() and a render, as the canvas's renderFrame() does. Both stubs are the
 *              display's 128×64 and measure text at the 6x10 font's 6 pixels a
 *              glyph, so the temperatures are right-aligned on both targets as
 *              on the device.
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <cstring>
#include <memory>

#include "ui.hpp"
#include "wd_zone_list.hpp"

#include "U8g2lib.h"
#include "call_log.h"
#include "editor_host.h"
#include "scenario_parity.h"
#include "scenario_u8g2_fonts.h"
#include "u8g2gl/u8g2gl_core.h"
#include "u8g2gl/u8g2gl_editor.h"

namespace {

/** One zone of the `spring` sample set. */
struct Zone {
    const char* name;
    const char* temp;
};

/** project/samples/spring.json: five zones, so the list has a second page. */
const Zone kSpring[] = {
    {"Seedlings", "21.5C"}, {"Tomatoes", "24.0C"}, {"Orchids", "19.5C"}, {"Herbs", "22.0C"}, {"Ferns", "18.0C"},
};

/** The scene's objects: the title, the widget, and its view's seven labels. */
constexpr size_t kSceneObjects = 9;
/** The widget's place among them: built second, after the title. */
constexpr size_t kWidgetObject = 1;
/**
 * By when the header's first dwell has ended, and the next has not: its
 * initial_delay_ms (500) and static_dwell_ms (1500) from the first measured
 * frame, with room, and short of a second dwell.
 */
constexpr uint32_t kAfterFirstDwellMs = 2600;

/** The fake clock firmware's ui_handler() reads. */
uint32_t g_now_ms = 0;
uint32_t now_ms() { return g_now_ms; }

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

// fill
// Gives the class the zones through its own ingestion API.
//   widget — the class, on either target
void fill(wd_zone_list& widget) {
    widget.begin();
    for (const Zone& zone : kSpring) {
        EXPECT_TRUE(widget.add_zone(zone.name, zone.temp)) << zone.name;
    }
    widget.commit();
}

// firmware_with_zones
// The generated ui_init() once, the main screen active, then the zones
// through the generated facade, as an application gives them.
void firmware_with_zones() {
    static bool initialised = false;
    if (!initialised) {
        u8g2gl_set_tick_cb(now_ms);
        g_now_ms = 0;
        ui_init();
        u8g2gl_set_active_screen(&ui_screen_main);
        initialised = true;
    }
    ui_main_zone_list_1_zones.begin();
    for (const Zone& zone : kSpring) {
        EXPECT_TRUE(ui_main_zone_list_1_zones.add_row(zone.name, zone.temp)) << zone.name;
    }
    ui_main_zone_list_1_zones.commit();
}

// host_with_zones
// A fresh host, loaded from the scene, given the font, the main screen built
// and the zones given to its instance of the class.
std::unique_ptr<editor_host> host_with_zones() {
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_SCENARIO_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);
    EXPECT_TRUE(host->build("main")) << host->error();
    EXPECT_EQ(host->object_count(), kSceneObjects);
    fill(*static_cast<wd_zone_list*>(host->object(kWidgetObject)));
    return host;
}

// render_both
// The screen, both ways, into the given stubs; whether they drew the same.
::testing::AssertionResult render_both(editor_host& host, U8G2& firmware, U8G2& editor) {
    display(firmware);
    display(editor);
    ui_screen_main_render(firmware);
    if (!host.render(editor)) {
        return ::testing::AssertionFailure() << "the editor could not render 'main': " << host.error();
    }
    return same_call_log(firmware, editor);
}

// drew_on_both
// Whether both stubs drew a text, or neither did, as wanted.
void drew_on_both(const U8G2& firmware, const U8G2& editor, const char* text, bool wanted) {
    EXPECT_EQ(drew_text(firmware, text), wanted) << "firmware, " << text;
    EXPECT_EQ(drew_text(editor, text), wanted) << "editor, " << text;
}

}  // namespace

TEST(HybridScenario, TheFirstPageDrawsIdenticallyLaidOutInTheInstancesColumns) {
    firmware_with_zones();
    std::unique_ptr<editor_host> host = host_with_zones();
    U8G2 firmware;
    U8G2 editor;
    ASSERT_TRUE(render_both(*host, firmware, editor));

    // --- The first three zones, the title and the header; not the second page ---
    for (const char* text : {"Larkspur", "Zones", "Seedlings", "21.5C", "Tomatoes", "Orchids", "19.5C"}) {
        drew_on_both(firmware, editor, text, true);
    }
    for (const char* text : {"Herbs", "Ferns", "zone", "--"}) {
        drew_on_both(firmware, editor, text, false);
    }
    EXPECT_EQ(ui_main_zone_list_1.first_shown(), 0u);
}

TEST(HybridScenario, TheHeadersDwellTurnsThePageOnBothTargetsAndTheyStillAgree) {
    firmware_with_zones();
    std::unique_ptr<editor_host> host = host_with_zones();
    auto& hosted = *static_cast<wd_zone_list*>(host->object(kWidgetObject));

    // --- Time passes on both, a millisecond at a time, past the first dwell ---
    // Each a frame, ticked then drawn, as ui_handler() and the canvas's
    // renderFrame() do: a label measures its text when it is first drawn.
    U8G2 ticked;
    U8G2 hosted_frames;
    display(ticked);
    display(hosted_frames);
    for (g_now_ms = 0; g_now_ms <= kAfterFirstDwellMs; ++g_now_ms) {
        ui_handler(ticked);
        host->tick(g_now_ms);
        ASSERT_TRUE(host->render(hosted_frames)) << host->error();
    }
    EXPECT_EQ(ui_main_zone_list_1.first_shown(), wd_zone_list::kSlots);
    EXPECT_EQ(hosted.first_shown(), wd_zone_list::kSlots);

    // --- The second page, drawn the same both ways ---
    U8G2 firmware;
    U8G2 editor;
    ASSERT_TRUE(render_both(*host, firmware, editor));
    for (const char* text : {"Herbs", "22.0C", "Ferns", "18.0C"}) {
        drew_on_both(firmware, editor, text, true);
    }
    for (const char* text : {"Seedlings", "Tomatoes", "Orchids"}) {
        drew_on_both(firmware, editor, text, false);
    }
    u8g2gl_set_active_screen(nullptr);
    u8g2gl_set_tick_cb(nullptr);
}
