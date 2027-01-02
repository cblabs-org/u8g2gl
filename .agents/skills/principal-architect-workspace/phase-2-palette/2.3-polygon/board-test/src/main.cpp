/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-2-palette/2.3-polygon/board-test/src/main.cpp
 *
 * Purpose: Shows polygons on the ESP32-S3-Nano and its 256x64 SSD1322, and
 *          times filling the whole display with one of 4, 10 and 64 corners.
 *          README.md beside this project says what should be seen.
 *
 * Description: Needs only the display. An arrow moves by itself, and the times
 *              go to the serial port every 5 seconds, so a monitor opened late
 *              misses nothing.
 *
 * Exports:
 * - setup():     Starts the display and the screen
 * - loop():      Moves the arrow, draws, and reports the times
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
    static uint32_t s_moved = 0;
    static uint32_t s_timed = 0;
    static int32_t s_step = 1;
    static int32_t s_x = 188;

    ui_handler(display);

    // --- Step 1: The arrow, a pixel every 40 ms, back and forth ---
    if (millis() - s_moved >= 40) {
        s_moved = millis();
        s_x += s_step;
        if (s_x >= 234 || s_x <= 182) {
            s_step = -s_step;
        }
        ui_set_arrow_x(s_x);
    }

    // --- Step 2: Every 5 seconds, how long a shape the size of the display takes ---
    if (millis() - s_timed >= 5000) {
        s_timed = millis();
        Serial.print("microseconds to fill the display, box: ");
        Serial.print(draw_time_us(ui_screen_timed_box_render));
        Serial.print("   polygon of 4 corners: ");
        Serial.print(draw_time_us(ui_screen_timed_4_render));
        Serial.print("   10: ");
        Serial.print(draw_time_us(ui_screen_timed_10_render));
        Serial.print("   64: ");
        Serial.println(draw_time_us(ui_screen_timed_64_render));
    }
}
