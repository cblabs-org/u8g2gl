/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_container_move_editor.cpp
 *
 * Purpose: Proves the editor target follows a moved container as firmware does
 *          (§7.2): the host builds the container-move fixture's screen through
 *          the registry, the widget's class moves its tray when its view is
 *          ready and on each tick, and the tray's objects are carried and its
 *          drawn elements are drawn from the tray's current corner. The
 *          designer's canvas builds and draws this way, so its frame follows
 *          the class as the device's does (test_container_move_fixture.cpp).
 *
 * Description: The CLI's container-move-project fixture: its committed editor
 *              target (expected_editor/), built by the editor host against the
 *              editor runtime and the widget's own class, and drawn into the
 *              U8G2 stub, whose call log records each draw's arguments.
 */
#include <gtest/gtest.h>

#include <cstring>

#include "U8g2lib.h"
#include "editor_host.h"
#include "fixture_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"
#include "wd_slider.hpp"

extern const u8g2gl_editor_registry& ui_editor_registry();

namespace {

// The object indices the fixture's scene gives, as the firmware unit's.
constexpr size_t kSlider = 0;
constexpr size_t kTray = 1;
constexpr size_t kTag = 2;
constexpr size_t kPip = 3;

// The tray's designed corner, and dot_x as the fixture declares it.
constexpr int16_t kDesignedX = 10;
constexpr int16_t kDesignedY = 20;
constexpr int32_t kDotX = 30;

// build
// A host with the fixture's home screen built, dot_x at its declared value.
void build(editor_host& host) {
    ASSERT_TRUE(host.load(U8G2GL_CONTAINER_MOVE_SCENE_PATH)) << host.error();
    host.provide_font("u8g2_font_6x10_mr", u8g2_font_6x10_mr);
    ASSERT_TRUE(host.set_int("dot_x", kDotX)) << host.error();
    ASSERT_TRUE(host.build("home")) << host.error();
}

// logged
// Whether the stub's log holds `op` with these leading arguments.
bool logged(const U8G2& display, const char* op, int32_t a0, int32_t a1, int32_t a2) {
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        const u8g2_stub_call& call = display.call_log[i];
        if (std::strcmp(call.op, op) == 0 && call.args[0] == a0 && call.args[1] == a1 && call.args[2] == a2) {
            return true;
        }
    }
    return false;
}

}  // namespace

TEST(ContainerMoveEditor, TheBuildCarriesTheTraysObjectsWhenItsViewIsReady) {
    editor_host host(ui_editor_registry());
    build(host);
    const int16_t tray_x = kDesignedX + wd_slider::kReadyShift;
    EXPECT_EQ(host.object(kTray)->get_x(), tray_x);
    EXPECT_EQ(host.object(kTag)->get_x(), tray_x + 2);
    EXPECT_EQ(host.object(kPip)->get_x(), tray_x + kDotX);
    EXPECT_EQ(host.object(kSlider)->get_x(), kDesignedX) << "the widget itself stays";
    host.teardown();
}

TEST(ContainerMoveEditor, TicksMoveTheTrayAndItsDrawnElementsAreDrawnFromItsCurrentCorner) {
    editor_host host(ui_editor_registry());
    build(host);
    for (uint32_t t = 0; t < wd_slider::kTickSteps + 2; ++t) {
        host.tick(t);
    }
    const int16_t tray_x = kDesignedX + wd_slider::kReadyShift;
    const int16_t tray_y = kDesignedY + wd_slider::kTickSteps;
    EXPECT_EQ(host.object(kTray)->get_y(), tray_y);
    EXPECT_EQ(host.object(kTag)->get_y(), tray_y + 2);

    U8G2 display;
    ASSERT_TRUE(host.render(display)) << host.error();
    EXPECT_TRUE(logged(display, "drawHLine", tray_x + 2, tray_y + 15, 20)) << "the mark, in the moved tray";
    EXPECT_FALSE(logged(display, "drawHLine", kDesignedX + 2, kDesignedY + 15, 20)) << "not where it was designed";
    EXPECT_TRUE(logged(display, "drawBox", tray_x + kDotX, tray_y + 13, 3)) << "the bound dot, in the moved tray";

    // A bound value after the move lands inside the tray, on the object and the drawing alike.
    ASSERT_TRUE(host.set_int("dot_x", 4)) << host.error();
    EXPECT_EQ(host.object(kPip)->get_x(), tray_x + 4);
    U8G2 after;
    ASSERT_TRUE(host.render(after)) << host.error();
    EXPECT_TRUE(logged(after, "drawBox", tray_x + 4, tray_y + 13, 3));
    host.teardown();
}
