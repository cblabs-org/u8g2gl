/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-2-palette/2.2-turned-text/board-test/src/main.cpp
 *
 * Purpose: Shows turned and double-size text and icons on the ESP32-S3-Nano
 *          and its 256x64 SSD1322. README.md beside this project says what
 *          should be seen.
 *
 * Description: Needs only the display. The number counts up and down by
 *              itself, and once a second the serial port gets the time the
 *              last frames took.
 *
 * Exports:
 * - setup():     Starts the display and the screen
 * - loop():      Changes the number, draws, and reports the time
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include <u8g2gl.h>
#include "ui.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, U8X8_PIN_NONE);

// The runtime asks for the time through this.
static uint32_t now_ms() {
    return millis();
}

// ─── The sketch ─────────────────────────────────────────────────────────────

void setup() {
    Serial.begin(115200);
    display.begin();
    if (!ui_display_matches(display)) {
        Serial.println("The display is not the one this was generated for.");
    }
    u8g2gl_set_tick_cb(now_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
}

void loop() {
    static uint32_t s_second = 0;
    static uint32_t s_longest_us = 0;

    // --- Step 1: Draw, and time it ---
    const uint32_t start = micros();
    ui_handler(display);
    const uint32_t took = micros() - start;
    if (took > s_longest_us) {
        s_longest_us = took;
    }

    // --- Step 2: Once a second, a new number and the longest time ---
    if (millis() - s_second >= 1000) {
        s_second = millis();
        const int32_t phase = static_cast<int32_t>(s_second / 1000) % 40;
        ui_level.set_value(phase < 20 ? phase : 40 - phase);
        Serial.print("longest frame, microseconds: ");
        Serial.println(s_longest_us);
        s_longest_us = 0;
    }
}
