/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_editor_parity.cpp
 * Purpose: The test that makes the two generation targets one ([UD-4], PR-04
 *          WO11; PROJECT.md, "Sharing is enforced by a test, not by intent").
 *          The committed compile fixture is rendered twice in one program: once
 *          by its generated firmware screen functions, and once by a host that
 *          builds the same screen from the generated scene description through
 *          the generated registry, knowing no element by name. The U8G2 stub's
 *          ordered call log must be identical. A thunk that spells a setter, an
 *          enumerator, an argument order or a default differently from firmware
 *          — or a scene that describes a property, style, parent or guard
 *          differently — makes the logs differ, and the failure names the first
 *          call that does.
 *
 *          Bound **text** is asserted on both targets: since PR-04 WO10b a
 *          label draws its bound subject's value, and each log must contain it
 *          as well as the two logs agreeing.
 *
 * Description: Firmware state comes from the generated `ui_init()` and setters;
 *              the editor host owns its own subjects and is given the same
 *              values, because a scene describes subjects but supplies no values
 *              (ui_spec §4.1). One fresh host per case, since the runtime cannot
 *              remove a subject observer (see editor_host::build()).
 *
 *              Linked against u8g2gl_editor_runtime — the runtime compiled with
 *              U8G2GL_EDITOR and default capacities, because an editor builds
 *              scenes the document's counted pool was never sized for. The
 *              firmware units run on the same library in the same process, so
 *              both paths share one stub and one runtime; only the capacity
 *              macros differ between translation units, and those are read in
 *              exactly one runtime file (src/core/u8g2gl_obj.cpp, the pool), which the
 *              generated units never compile.
 */
#include <gtest/gtest.h>

#include <cstring>
#include <memory>

#include "ui.hpp"

#include "U8g2lib.h"
#include "call_log.h"
#include "editor_host.h"
#include "fixture_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"

namespace {

// ensure_firmware_initialised
// The generated ui_init(), once per program: it registers every firmware
// binding, and a second call would bind every static object again.
void ensure_firmware_initialised() {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
}

// The fixture's subject values for one case, applied to both targets.
struct fixture_values {
    const char* station = "Euston";
    const char* message = "On time";
    bool wifi = true;
    uint32_t time = 0;
    int32_t level = 10;
    bool show_panel = false;
    int32_t knob_x = 5;
    int32_t temperature = 21;
};

// set_firmware
// Through the generated setters, as an application would.
void set_firmware(const fixture_values& v) {
    ensure_firmware_initialised();
    ui_set_station_name(v.station);
    ui_set_service_message(v.message);
    ui_set_wifi_connected(v.wifi);
    ui_set_system_time(v.time);
    ui_set_level(v.level);
    ui_set_show_panel(v.show_panel);
    ui_set_knob_x(v.knob_x);
    ui_set_temperature(v.temperature);
}

// editor_for
// A fresh host, loaded from the generated scene, given what a host supplies:
// the font and image data by the names the scene uses, and subject values.
// The image bytes are the fixture's compiled ones — the host may supply assets
// however it likes, and sharing them makes the bitmap pointer comparable.
std::unique_ptr<editor_host> editor_for(const fixture_values& v) {
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_EDITOR_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_mr", u8g2_font_6x10_mr);
    host->provide_font("u8g2_font_5x7_mr", u8g2_font_5x7_mr);
    // PR-04 WO14: the scene names this font exactly as U8G2 does, capitals and
    // all, so the editor journey resolves it by the same string the firmware
    // alias is spelled from.
    host->provide_font("u8g2_font_helvR08_tr", u8g2_font_helvR08_tr);
    // A <bdf> font follows the same path as a <builtin> —
    // the host hands over the same ui_font_* pointer ui_fonts.cpp compiled,
    // by the name the scene uses, exactly as it does for a U8G2 built-in above.
    host->provide_font("font_4x6", ui_font_font_4x6);
    host->provide_font("font_arrow_mini", ui_font_font_arrow_mini);
    host->provide_image("icon_wifi", ui_image_icon_wifi);
    // A <convert> image is an image like any other to the host.
    host->provide_image("logo_mark", ui_image_logo_mark);
    EXPECT_TRUE(host->set_string("station_name", v.station));
    EXPECT_TRUE(host->set_string("service_message", v.message));
    EXPECT_TRUE(host->set_bool("wifi_connected", v.wifi));
    EXPECT_TRUE(host->set_time("system_time", v.time));
    EXPECT_TRUE(host->set_int("level", v.level));
    EXPECT_TRUE(host->set_bool("show_panel", v.show_panel));
    EXPECT_TRUE(host->set_int("knob_x", v.knob_x));
    EXPECT_TRUE(host->set_int("temperature", v.temperature));
    return host;
}

// same_screen
// Renders one screen both ways from the same values and compares the logs.
//   render_firmware — the generated ui_screen_<name>_render
//   screen          — its name in the scene
//   v               — the values both targets get
::testing::AssertionResult same_screen(void (*render_firmware)(U8G2&), const char* screen, const fixture_values& v,
                                       U8G2* firmware_out = nullptr, U8G2* editor_out = nullptr) {
    set_firmware(v);
    U8G2 firmware;
    render_firmware(firmware);

    std::unique_ptr<editor_host> host = editor_for(v);
    if (!host->build(screen)) {
        return ::testing::AssertionFailure() << "the editor could not build '" << screen << "': " << host->error();
    }
    U8G2 editor;
    if (!host->render(editor)) {
        return ::testing::AssertionFailure() << "the editor could not render '" << screen << "': " << host->error();
    }
    if (firmware_out != nullptr) {
        *firmware_out = firmware;
    }
    if (editor_out != nullptr) {
        *editor_out = editor;
    }
    return same_call_log(firmware, editor);
}

// drew_text
// Whether a stub logged drawUTF8 with exactly `text`.
bool drew_text(const U8G2& display, const char* text) {
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, "drawUTF8") == 0 && std::strcmp(display.call_log[i].text, text) == 0) {
            return true;
        }
    }
    return false;
}

// count_op
// How many calls to `op` a stub logged.
int count_op(const U8G2& display, const char* op) {
    int n = 0;
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        n += std::strcmp(display.call_log[i].op, op) == 0 ? 1 : 0;
    }
    return n;
}

// op_index
// The log position of the `nth` (0-based) call to `op`, or -1 if there is none.
int op_index(const U8G2& display, const char* op, int nth) {
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, op) == 0 && nth-- == 0) {
            return i;
        }
    }
    return -1;
}

// expect_clipped_draw_box
// Asserts the `nth` drawBox is drawn inside exactly the given clip window — set
// immediately before it, reset immediately after — as u8g2gl_clip_scope draws.
void expect_clipped_draw_box(const U8G2& display, int nth, int32_t x0, int32_t y0, int32_t x1, int32_t y1) {
    const int box = op_index(display, "drawBox", nth);
    ASSERT_GT(box, 0);
    ASSERT_LT(box + 1, display.call_log_count);
    const u8g2_stub_call& before = display.call_log[box - 1];
    EXPECT_STREQ(before.op, "setClipWindow");
    EXPECT_EQ(before.args[0], x0);
    EXPECT_EQ(before.args[1], y0);
    EXPECT_EQ(before.args[2], x1);
    EXPECT_EQ(before.args[3], y1);
    EXPECT_STREQ(display.call_log[box + 1].op, "setMaxClipWindow");
}

}  // namespace

// --- §13.12's worked example ---

TEST(EditorParity, HomeScreenDrawsIdenticallyThroughTheRegistry) {
    fixture_values v;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_home_render, "home", v, &firmware, &editor));
    // Not vacuous: the composite's three objects, the icon, the rule and msg all
    // reached the stub — five clipped objects and the full-width rule.
    EXPECT_EQ(count_op(firmware, "setClipWindow"), 5);
    EXPECT_EQ(count_op(firmware, "drawXBMP"), 1);
    EXPECT_EQ(count_op(firmware, "drawHLine"), 1);
    // Both bound labels draw their subjects' text, on both targets.
    EXPECT_TRUE(drew_text(firmware, "Euston"));
    EXPECT_TRUE(drew_text(firmware, "On time"));
    EXPECT_TRUE(drew_text(editor, "Euston"));
    EXPECT_TRUE(drew_text(editor, "On time"));
}

TEST(EditorParity, HomeScreenWithNewBoundTextOnBothTargets) {
    fixture_values v;
    v.station = "Crewe";
    v.message = "Delayed";
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_home_render, "home", v, &firmware, &editor));
    EXPECT_TRUE(drew_text(firmware, "Crewe"));
    EXPECT_TRUE(drew_text(firmware, "Delayed"));
    EXPECT_TRUE(drew_text(editor, "Crewe"));
    EXPECT_TRUE(drew_text(editor, "Delayed"));
}

TEST(EditorParity, HomeScreenWithTheIconHiddenByItsFlagBinding) {
    fixture_values v;
    v.wifi = false;
    U8G2 firmware;
    EXPECT_TRUE(same_screen(ui_screen_home_render, "home", v, &firmware));
    EXPECT_EQ(count_op(firmware, "drawXBMP"), 0);
    EXPECT_EQ(count_op(firmware, "setClipWindow"), 4);
}

// --- The static screen: bound width, segment, hidden container, guards ---

TEST(EditorParity, GaugesScreenWithThePanelHidden) {
    fixture_values v;
    U8G2 firmware;
    EXPECT_TRUE(same_screen(ui_screen_gauges_render, "gauges", v, &firmware));
    // The bound-width box, the upper-left dial and the pixel are drawn; the
    // hidden panel's line and label are not, and the hidden ghost never is.
    EXPECT_EQ(count_op(firmware, "drawBox"), 1);
    EXPECT_EQ(count_op(firmware, "drawCircle"), 1);
    EXPECT_EQ(count_op(firmware, "drawPixel"), 1);
    EXPECT_EQ(count_op(firmware, "drawHLine"), 0);
    EXPECT_EQ(count_op(firmware, "drawUTF8"), 0);
}

TEST(EditorParity, GaugesScreenWithThePanelShownAndTheBlipGuardedOff) {
    fixture_values v;
    v.show_panel = true;
    v.wifi = false;
    v.level = 30;
    U8G2 firmware;
    EXPECT_TRUE(same_screen(ui_screen_gauges_render, "gauges", v, &firmware));
    // Panel shown: its line and its right-aligned "Note" (a named style) draw;
    // the pixel's own guard now hides it; the box reads the new level.
    EXPECT_EQ(count_op(firmware, "drawHLine"), 1);
    EXPECT_EQ(count_op(firmware, "drawUTF8"), 1);
    EXPECT_EQ(count_op(firmware, "drawPixel"), 0);
    EXPECT_EQ(firmware.last_draw_box_w, 30);
}

// --- The Chief Architect's emission rulings (PR-04 WO10b) ---

TEST(EditorParity, BoundsScreenDrawsIdenticallyThroughTheRegistry) {
    // Container-relative bound positions on a draw call and an object (the
    // origin crosses as the scene's `origin`, into the draw argument and into
    // bind_x), an int drawn through its format, and a named style that sets
    // font_mode — a property only u8g2gl_obj declares, which the editor could
    // not apply before WO10b declared it there.
    fixture_values v;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_bounds_render, "bounds", v, &firmware, &editor));
    EXPECT_EQ(count_op(firmware, "drawBox"), 2);
    EXPECT_EQ(firmware.last_draw_box_x, 5);   // dot, last drawn, at its value
    EXPECT_TRUE(drew_text(firmware, "21°C"));
    EXPECT_TRUE(drew_text(editor, "21°C"));
    EXPECT_GE(count_op(firmware, "setFontMode"), 1);
}

TEST(EditorParity, BoundsScreenWithAMovedKnobAndANewTemperature) {
    fixture_values v;
    v.knob_x = -7;
    v.temperature = 30;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_bounds_render, "bounds", v, &firmware, &editor));
    EXPECT_TRUE(drew_text(firmware, "30°C"));
    EXPECT_TRUE(drew_text(editor, "30°C"));
}

// --- A bound draw call inside a container is clipped to it (§13.5, [D-18]) ---
// track_knob is a draw call with a bound x inside the track (40, 10, 60 x 20);
// knob_x = 58 puts it at 98..101, overhanging the track's last column, 99. An
// object child is clipped to its container, so the draw call is too, on both
// targets, by the same u8g2gl_clip_scope. dot, bound but on the screen, has no
// container and is not clipped.

TEST(EditorParity, BoundsScreenClipsTheOverhangingKnobToItsTrackOnBothTargets) {
    fixture_values v;
    v.knob_x = 58;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_bounds_render, "bounds", v, &firmware, &editor));
    ASSERT_EQ(count_op(firmware, "drawBox"), 2);
    EXPECT_EQ(firmware.call_log[op_index(firmware, "drawBox", 0)].args[0], 98);   // track_knob: 40 + 58

    // The track's effective clip, far corner exclusive (u8g2gl_apply_clip()).
    expect_clipped_draw_box(firmware, 0, 40, 10, 100, 30);
    expect_clipped_draw_box(editor, 0, 40, 10, 100, 30);

    // dot: no clip window is set for it.
    EXPECT_STRNE(firmware.call_log[op_index(firmware, "drawBox", 1) - 1].op, "setClipWindow");
    EXPECT_STRNE(editor.call_log[op_index(editor, "drawBox", 1) - 1].op, "setClipWindow");
}

// --- Bound draw-call arguments clamp, on both targets (PR-4R WO4, §13.5) ---
// Before WO4 both targets wrapped an out-of-range bound argument in the draw
// function's int16_t parameter, identically, so the call-for-call comparison
// passed on wrapped values. The asserted values below are the object path's:
// origin plus value, clamped into int16_t by u8g2gl_coord_bound().

TEST(EditorParity, BoundsScreenWithAKnobBeyondInt16OnBothTargets) {
    // knob_x = 40000: track_knob at 40 + 40000 and dot at 40000 both clamp to
    // INT16_MAX. Before WO4 both logs held 40040 and 40000.
    fixture_values v;
    v.knob_x = 40000;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_bounds_render, "bounds", v, &firmware, &editor));
    EXPECT_EQ(count_op(firmware, "drawBox"), 2);
    EXPECT_EQ(firmware.last_draw_box_x, INT16_MAX);   // dot
    EXPECT_EQ(editor.last_draw_box_x, INT16_MAX);

    // knob_x = -40000: both clamp to INT16_MIN, which U8G2 is given as its
    // two's-complement position, 32768. Before WO4: 25576 and 25536, on screen.
    v.knob_x = -40000;
    U8G2 firmware_low;
    U8G2 editor_low;
    EXPECT_TRUE(same_screen(ui_screen_bounds_render, "bounds", v, &firmware_low, &editor_low));
    EXPECT_EQ(count_op(firmware_low, "drawBox"), 2);
    EXPECT_EQ(firmware_low.last_draw_box_x, 32768);
    EXPECT_EQ(editor_low.last_draw_box_x, 32768);
}

TEST(EditorParity, GaugesScreenWithABoundWidthBeyondInt16OnBothTargets) {
    // level_bar's width is bound, with no origin: a size clamps with origin 0,
    // as the object path's bind_width does. level = 40000 clamps to INT16_MAX
    // and draws; before WO4 it wrapped to -25536 and was refused as a size.
    fixture_values v;
    v.level = 40000;
    U8G2 firmware;
    U8G2 editor;
    EXPECT_TRUE(same_screen(ui_screen_gauges_render, "gauges", v, &firmware, &editor));
    EXPECT_EQ(count_op(firmware, "drawBox"), 1);
    EXPECT_EQ(firmware.last_draw_box_w, INT16_MAX);
    EXPECT_EQ(editor.last_draw_box_w, INT16_MAX);

    // level = -40000 clamps to INT16_MIN, a negative size: nothing is drawn.
    // Before WO4 it wrapped to 25536 and drew a box that wide.
    v.level = -40000;
    U8G2 firmware_low;
    U8G2 editor_low;
    EXPECT_TRUE(same_screen(ui_screen_gauges_render, "gauges", v, &firmware_low, &editor_low));
    EXPECT_EQ(count_op(firmware_low, "drawBox"), 0);
    EXPECT_EQ(count_op(editor_low, "drawBox"), 0);
}

TEST(EditorParity, TheSceneSuppliesNoSubjectValues) {
    // The host starts from zero values and must be given them (ui_spec §4.1):
    // editor_host::load() refuses a scene whose subjects carry a value, so a
    // successful load is the assertion.
    editor_host host(ui_editor_registry());
    EXPECT_TRUE(host.load(U8G2GL_EDITOR_SCENE_PATH)) << host.error();
}
