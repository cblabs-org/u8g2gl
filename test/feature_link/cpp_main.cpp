/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp_main.cpp
 *
 * Purpose: The firmware around the link guard's hand-written C++: one screen
 *          holding one object, drawn, and one call that may use an optional
 *          feature. With neither using one, no feature may be in the program.
 *
 * Description: FEATURE_LINK_CLASS is the framework class of the object.
 *              use_feature() is the program's own, from cpp/<program>.cpp.
 *
 * Implements:
 * - main(): Set one screen up, run use_feature() and draw one frame
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "use_feature.h"

/** The one object, of the class under test. */
static FEATURE_LINK_CLASS s_object;
static u8g2gl_obj* const s_objs[] = {&s_object};
static const uint8_t s_parents[] = {U8G2GL_NO_PARENT};

/** @brief The screen's tick. */
static uint32_t screen_tick(uint32_t now_ms) {
    return s_object.tick(now_ms);
}

/** @brief The screen's render. */
static void screen_render(U8G2& display) {
    u8g2gl_render_object(display, s_objs, s_parents, 0);
}

static constexpr u8g2gl_screen_desc s_screen_desc = {
    s_objs, s_parents, 1, nullptr, nullptr, nullptr, screen_tick, screen_render,
};
static u8g2gl_screen s_screen(s_screen_desc);

// main
// The calls of a sketch's setup() and one loop().
int main() {
    static U8G2 display;
    u8g2gl_set_tick_cb([]() -> uint32_t { return 0; });
    s_object.set_coords(0, 0, 60, 12);
    use_feature(display, s_screen);
    u8g2gl_set_active_screen(&s_screen);
    ui_handler(display);
    return 0;
}
