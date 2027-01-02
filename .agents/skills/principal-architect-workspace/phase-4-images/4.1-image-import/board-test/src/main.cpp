/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-4-images/4.1-image-import/board-test/src/main.cpp
 *
 * Purpose: Shows pictures made by the designer's import on the ESP32-S3-Nano
 *          and its 256x64 SSD1322. README.md beside this project says what
 *          should be seen.
 *
 * Description: Needs only the display. Two screens take turns, 8 seconds each.
 *
 * Exports:
 * - setup():     Starts the display and the first screen
 * - loop():      Draws, and changes the screen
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
    static uint32_t s_changed = 0;
    static bool s_methods = false;

    ui_handler(display);

    if (millis() - s_changed >= 8000) {
        s_changed = millis();
        s_methods = !s_methods;
        u8g2gl_set_active_screen(s_methods ? &ui_screen_methods : &ui_screen_main);
    }
}
