/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/footprint/src/hybrid/main.cpp
 * Purpose: The hybrid scenario's footprint build (M-1 WO1): the code the
 *          generator emits for test/scenarios/hybrid/project, linked with the
 *          runtime as a firmware would link it, so its size less
 *          baseline_ssd1306's is what U8G2GL costs for this screen set.
 * Description: The least firmware that uses the generated UI: construct the
 *              panel the target declares, ui_init(), activate the main
 *              screen, and call ui_handler() each loop, which ticks and
 *              renders it (§12.1).
 *              Built, never flashed: the pins only need to compile.
 */

#include <Arduino.h>
#include <U8g2lib.h>

#include "../../generated/hybrid/generated/ui.hpp"  // by its path: no -I (A-1 WO3)

// --- The target's panel, with the rotation the layout was resolved for ---
static U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, U8X8_PIN_NONE);

/** @brief The runtime's time source: Arduino's millis(). */
static uint32_t tick_ms() {
    return millis();
}

void setup() {
    display.begin();
    u8g2gl_set_tick_cb(tick_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
}

void loop() {
    ui_handler(display);
}
