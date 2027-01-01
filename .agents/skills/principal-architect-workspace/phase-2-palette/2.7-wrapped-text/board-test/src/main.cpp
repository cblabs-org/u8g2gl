/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-2-palette/2.7-wrapped-text/board-test/src/main.cpp
 *
 * Purpose: Shows text on several lines on the ESP32-S3-Nano and its 256x64
 *          SSD1322, and times it against the same text in separate labels.
 *          README.md beside this project says what should be seen.
 *
 * Description: Needs only the display. The message on the left changes by
 *              itself every 3 seconds, and the two times go to the serial port
 *              with it, so a monitor opened late misses nothing.
 *
 * Exports:
 * - setup():     Starts the display and the screen
 * - loop():      Changes the message, draws, and reports the times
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

// draw_time_us
// How long a screen takes to draw into memory, the sending left out: the
// average of 20 frames.
static uint32_t draw_time_us(void (*render)(U8G2&)) {
    const uint32_t start = micros();
    for (int frame = 0; frame < 20; ++frame) {
        display.clearBuffer();
        render(display);
    }
    return (micros() - start) / 20;
}

void loop() {
    static const char* const MESSAGES[] = {
        "The heating is on until ten.",
        "Two short lines,\nand a line break.",
        "A long message fills as many lines as it needs, and stops in dots if they run out of room here.",
        "Donaudampfschifffahrtsgesellschaft is one word, so it is cut.",
        "",
    };
    static uint32_t s_changed = 0;
    static size_t s_message = 0;

    ui_handler(display);

    // --- Every 3 seconds: the times, and the next message ---
    if (millis() - s_changed >= 3000) {
        s_changed = millis();
        Serial.print("one label, microseconds: ");
        Serial.print(draw_time_us(ui_screen_timed_wrap_render));
        Serial.print("   eight labels: ");
        Serial.println(draw_time_us(ui_screen_timed_labels_render));
        s_message = (s_message + 1) % (sizeof(MESSAGES) / sizeof(MESSAGES[0]));
        ui_set_message(MESSAGES[s_message]);
    }
}
