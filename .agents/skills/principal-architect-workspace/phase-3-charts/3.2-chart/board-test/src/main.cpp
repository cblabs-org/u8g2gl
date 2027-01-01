/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.2-chart/board-test/src/main.cpp
 *
 * Purpose: Tries the three kinds of chart on the ESP32-S3-Nano and its 256x64
 *          SSD1322, and times them. README.md beside this project says what
 *          should happen.
 *
 * Description: Needs no controls. Pins are named by D number, because this board
 *              can be built to count them either way.
 *
 * Exports:
 * - setup(): Starts the display, shows and times a chart of 16383 readings
 * - loop():  Feeds the three charts, and changes the trace's speed
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include "u8g2gl_generated_config.h"
#include <u8g2gl.h>
#include "ui.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC);

// ─── The readings ───────────────────────────────────────────────────────────

static const uint32_t STAGE_MS = 15000;                     // at each speed
static const uint32_t SPEEDS[] = {20, 50, 100, 200};        // heart readings a second
static const uint32_t DAY_MS = 200;                         // between temperatures
static const uint32_t MUSIC_MS = 50;                        // between sets of bands
static const uint8_t BANDS = 16;
static const uint32_t BEAT = 50;                            // readings in one heartbeat

static uint32_t s_slowest_us = 0;
static uint32_t s_frames = 0;

static uint32_t now_ms() {
    return millis();
}

// draw
// One turn of the frame loop, timed.
static void draw() {
    const uint32_t start = micros();
    ui_handler(display);
    const uint32_t taken = micros() - start;
    s_slowest_us = max(s_slowest_us, taken);
    s_frames += taken > 1000 ? 1 : 0;  // one that sent nothing takes far less
}

// heartbeat
// One reading of a made-up heart, 0 to 255.
static int32_t heartbeat(uint32_t count) {
    switch (count % BEAT) {
        case 8: return 110;
        case 9: return 120;
        case 15: return 60;
        case 16: return 250;
        case 17: return 20;
        case 24: return 115;
        case 25: return 130;
        case 26: return 115;
        default: return 90 + static_cast<int32_t>(random(5));
    }
}

// show_history
// A chart of 16383 readings with one spike, and how long it takes to draw.
static void show_history() {
    for (int32_t i = 0; i < 16383; ++i) {
        ui_add_years(i == 9000 ? 900 : 200 + i % 100);
    }
    u8g2gl_set_active_screen(&ui_screen_history);
    draw();
    Serial.printf("16383 readings: first frame %lu us\n", static_cast<unsigned long>(s_slowest_us));
    delay(5000);
}

// play_music
// Sixteen bands that jump and die away, as an equalizer's do.
static void play_music() {
    static uint8_t s_levels[BANDS] = {};
    for (uint8_t& level : s_levels) {
        level = random(12) == 0 ? static_cast<uint8_t>(random(120, 256)) : static_cast<uint8_t>(level * 9 / 10);
    }
    ui_set_bands(s_levels, BANDS);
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
    delay(2000);  // time to open the serial monitor
    show_history();
    u8g2gl_set_active_screen(&ui_screen_charts);
}

void loop() {
    static uint32_t s_stage = 0;
    static uint32_t s_stage_ms = millis();
    static uint32_t s_heart = 0;
    static uint32_t s_day_ms = 0;
    static uint32_t s_day = 0;
    static uint32_t s_music_ms = 0;
    const uint32_t now = millis();

    // --- Step 1: The heart, as many readings as the time since calls for ---
    const uint32_t due = (now - s_stage_ms) * SPEEDS[s_stage] / 1000;
    for (; s_heart < due; ++s_heart) {
        ui_add_heart(heartbeat(s_heart));
    }

    // --- Step 2: A day of temperatures, in tenths, with a fault now and then ---
    if (now - s_day_ms >= DAY_MS) {
        s_day_ms = now;
        ++s_day;
        const int32_t tenths = 120 + static_cast<int32_t>(75.0f * sinf(static_cast<float>(s_day) * 0.065f)) + random(6);
        ui_add_outside(s_day % 60 < 4 ? U8G2GL_NO_READING : tenths);
    }

    // --- Step 3: The equalizer ---
    if (now - s_music_ms >= MUSIC_MS) {
        s_music_ms = now;
        play_music();
    }
    draw();

    // --- Step 4: The next speed ---
    if (now - s_stage_ms >= STAGE_MS) {
        Serial.printf("Heart at %lu readings a second: %lu frames a second, slowest %lu us\n",
                      static_cast<unsigned long>(SPEEDS[s_stage]), static_cast<unsigned long>(s_frames * 1000 / STAGE_MS),
                      static_cast<unsigned long>(s_slowest_us));
        s_stage = (s_stage + 1) % (sizeof(SPEEDS) / sizeof(SPEEDS[0]));
        s_stage_ms = now;
        s_heart = 0;
        s_frames = 0;
        s_slowest_us = 0;
    }
}
