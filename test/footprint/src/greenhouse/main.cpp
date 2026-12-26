/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/footprint/src/greenhouse/main.cpp
 * Purpose: The greenhouse scenario's footprint build (M-3 WO1): the code the
 *          generator emits for test/scenarios/greenhouse/project, linked with
 *          the runtime as a firmware would link it, so its size less
 *          baseline_ssd1322's is what U8G2GL costs a design of eight screens.
 * Description: The least firmware that uses the generated UI: construct the
 *              panel the target declares, ui_init(), activate the main
 *              screen, and call ui_handler() each loop, which ticks and
 *              renders it (§12.1).
 *              The project's screens are reached by input, so the loop also
 *              passes one event to ui_dispatch() when there is one: without
 *              it the input path and the screens it loads would not be
 *              linked, and the build would measure a menu nobody can use.
 *              Built, never flashed: the pins only need to compile.
 */

#include <Arduino.h>
#include <U8g2lib.h>

#include "../../generated/greenhouse/generated/ui.hpp"  // by its path: no -I (A-1 WO3)

// --- The target's panel, with the rotation the layout was resolved for ---
static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, 5, 4, U8X8_PIN_NONE);

/** @brief The runtime's time source: Arduino's millis(). */
static uint32_t tick_ms() {
    return millis();
}

// Stands in for the application's button reader. Volatile, so the compiler
// cannot prove it is always NONE and drop the input path from the link.
static volatile uint8_t s_pending_event = U8G2GL_EVENT_NONE;

void setup() {
    display.begin();
    u8g2gl_set_tick_cb(tick_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
}

void loop() {
    // --- Input first, so a press is drawn in the same frame ---
    const uint8_t event = s_pending_event;
    if (event != U8G2GL_EVENT_NONE) {
        s_pending_event = U8G2GL_EVENT_NONE;
        ui_dispatch(static_cast<u8g2gl_event_t>(event));
    }

    ui_handler(display);
}
