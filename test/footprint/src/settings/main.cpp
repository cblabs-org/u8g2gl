/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/footprint/src/settings/main.cpp
 * Purpose: The settings scenario's footprint build (M-1 WO1): the code the
 *          generator emits for test/scenarios/settings/project, linked with the
 *          runtime as a firmware would link it, so its size less
 *          baseline_ssd1306's is what U8G2GL costs for this screen set.
 * Description: The least firmware that uses the generated UI: construct the
 *              panel the target declares, ui_init(), activate the main
 *              screen, and call ui_handler() each loop, which ticks and
 *              renders it (§12.1).
 *              The project is a menu driven by input, so the loop also
 *              passes one event to ui_dispatch() when there is one: without
 *              it the input path and the screens it loads would not be
 *              linked, and the build would measure a menu nobody can use.
 *              Built, never flashed: the pins only need to compile.
 */

#include <Arduino.h>
#include <U8g2lib.h>

#include "../../generated/settings/generated/ui.hpp"  // by its path: no -I (A-1 WO3)

// --- The target's panel, with the rotation the layout was resolved for ---
static U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, U8X8_PIN_NONE);

/** @brief The runtime's time source: Arduino's millis(). */
static uint32_t tick_ms() {
    return millis();
}

// Stands in for the application's button reader. Volatile, so the compiler
// cannot prove it is always NONE and drop the input path from the link.
static volatile uint8_t s_pending_event = U8G2GL_EVENT_NONE;

/** @brief The project's <event_cb>, which the application defines (§12.3). */
void on_units_pressed(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {
    (void)target;
    (void)trigger;
}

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
