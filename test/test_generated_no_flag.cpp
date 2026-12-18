/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_generated_no_flag.cpp
 *
 * Purpose: Proves a generated project needs no build flag (§16). The Arduino
 *          IDE compiles a library on its own and cannot pass a project-wide
 *          define, so a project built there never names
 *          `U8G2GL_GENERATED_CONFIG`. This program is built exactly that way:
 *          the generated fixture's units against the plain runtime library,
 *          `u8g2gl`, with the define nowhere in the build. It must still bind
 *          into a pool of exactly the document's size, the one ui_init() hands
 *          over, and its bindings must work.
 *
 * Description: Links test/generated_fixture/generated/ (the compile layer's
 *              committed output) with `u8g2gl` and a fonts unit compiled
 *              without the define. Runs ui_init() once, then checks the pool is
 *              the generated one (exactly full, where the 16-slot built-in pool
 *              would have room left) and that a bound label draws its subject.
 */
#include <gtest/gtest.h>

#include "ui.hpp"

#include "fixture_u8g2_fonts.h"
#include "U8g2lib.h"
#include "u8g2gl/u8g2gl_core.h"
#include "u8g2gl/u8g2gl_obj.h"
#include "u8g2gl/u8g2gl_subject.h"

#include <cstring>
#include <string>
#include <vector>

#ifdef U8G2GL_GENERATED_CONFIG
#error "this program proves a build without U8G2GL_GENERATED_CONFIG; it must not be defined"
#endif

// The fixture counts 7 bindings; the built-in pool holds 16. The test below
// tells the two apart only while the generated pool is the smaller.
static_assert(U8G2GL_MAX_TOTAL_BINDINGS == 7, "the fixture's counted total");
static_assert(U8G2GL_MAX_TOTAL_BINDINGS < U8G2GL_BUILTIN_BINDING_SLOTS,
              "the generated pool must be smaller than the built-in one to be told apart");

namespace {

// ensure_ui_initialised
// The generated ui_init(), once for the program: a second run would bind every
// value binding again, into a pool sized for one run.
void ensure_ui_initialised() {
    static bool initialised = false;
    if (!initialised) {
        ui_init();
        initialised = true;
    }
}

// drawn_texts
// Every drawUTF8 text the stub's call log recorded, in call order.
std::vector<std::string> drawn_texts(const U8G2& display) {
    std::vector<std::string> texts;
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, "drawUTF8") == 0) {
            texts.emplace_back(display.call_log[i].text);
        }
    }
    return texts;
}

}  // namespace

TEST(GeneratedNoFlag, UiInitBindsInThePoolItDeclaresNotTheBuiltInOne) {
    // After ui_init() the document's 7 bindings fill its 7-slot pool, so one
    // more, on a fresh object with a subject that has room, is refused. Had the
    // bindings landed in the 16-slot built-in pool, it would succeed.
    ensure_ui_initialised();
    u8g2gl_subject_int_n<1> spare(0);
    u8g2gl_obj probe;
    EXPECT_FALSE(probe.bind_x(&spare, 0));
}

TEST(GeneratedNoFlag, BoundLabelsDrawTheirSubjectsText) {
    ensure_ui_initialised();
    ui_set_station_name("Euston");
    ui_set_service_message("On time");
    U8G2 display;
    u8g2gl_set_active_screen(&ui_screen_home);
    ui_handler(display);

    const std::vector<std::string> drawn = drawn_texts(display);
    ASSERT_GE(drawn.size(), 2u);
    EXPECT_EQ(drawn.front(), "Euston");
    EXPECT_EQ(drawn.back(), "On time");

    // A change reaches the label through its binding and schedules a frame.
    ui_set_service_message("Delayed");
    U8G2 next;
    ui_handler(next);
    EXPECT_EQ(next.send_count, 1);
    const std::vector<std::string> redrawn = drawn_texts(next);
    ASSERT_FALSE(redrawn.empty());
    EXPECT_EQ(redrawn.back(), "Delayed");
}
