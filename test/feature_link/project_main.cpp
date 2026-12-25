/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/project_main.cpp
 *
 * Purpose: The firmware around each generated design the link guard links: what
 *          an Arduino sketch calls and nothing more, so every optional feature
 *          in the program is there because the design put it there.
 *
 * Description: Shared by every design; each has a screen called main.
 *              ui_dispatch() is not called, since that is the application's own
 *              C++: a design with a focus ring links the focus code without it.
 *
 * Implements:
 * - main(): Set the design up and draw one frame
 * - on_units_pressed(): The settings scenario's callback
 */
#include <U8g2lib.h>
#include "ui.hpp"

/** @brief The settings scenario's <event_cb>, unused and dropped in the others. */
void on_units_pressed(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {
    (void)target;
    (void)trigger;
}

// main
// The calls of a sketch's setup() and one loop().
int main() {
    static U8G2 display;
    u8g2gl_set_tick_cb([]() -> uint32_t { return 0; });
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
    ui_handler(display);
    return 0;
}
