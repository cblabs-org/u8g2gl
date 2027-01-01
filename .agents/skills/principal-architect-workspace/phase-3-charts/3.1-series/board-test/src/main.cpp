/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.1-series/board-test/src/main.cpp
 *
 * Purpose: Tries two series on the ESP32-S3-Nano and its 256x64 SSD1322, and
 *          times them. README.md beside this project says what should happen.
 *
 * Description: Needs no controls. Pins are named by D number, because this board
 *              can be built to count them either way.
 *
 * Exports:
 * - setup(): Starts the display, times a series, and shows the graphs
 * - loop():  Adds a reading to each series ten times a second, and draws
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

static const uint32_t READING_MS = 100;    // between readings
static const uint32_t FAULT_EVERY = 50;    // readings between two gaps
static const uint32_t FAULT_LENGTH = 5;    // readings missing in each
static const uint32_t REPORT_EVERY = 50;   // readings between two reports
static const uint32_t TIMED_ADDS = 10000;

static uint32_t now_ms() {
    return millis();
}

// time_adds
// How long one ui_add_wave() takes, bound to two graphs, over many wraps.
static void time_adds() {
    const uint32_t start = micros();
    for (uint32_t i = 0; i < TIMED_ADDS; ++i) {
        ui_add_wave(static_cast<int32_t>(i % 1000));
    }
    const uint32_t taken = micros() - start;
    Serial.printf("One reading: %lu ns, over %lu readings\n",
                  static_cast<unsigned long>(taken / (TIMED_ADDS / 1000)), static_cast<unsigned long>(TIMED_ADDS));
    ui_clear_wave();
}

// add_readings
// One more reading for each series: a wave with gaps, and noise.
static void add_readings(uint32_t count) {
    const int32_t wave = 500 + static_cast<int32_t>(480.0f * sinf(static_cast<float>(count) * 0.1f));
    ui_set_latest(wave);
    ui_add_wave(count % FAULT_EVERY < FAULT_LENGTH ? U8G2GL_NO_READING : wave);
    ui_add_noise(random(256));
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
    u8g2gl_set_active_screen(&ui_screen_graphs);
    delay(2000);  // time to open the serial monitor
    time_adds();
}

void loop() {
    static uint32_t s_last_ms = 0;
    static uint32_t s_count = 0;
    static uint32_t s_slowest_us = 0;

    if (millis() - s_last_ms >= READING_MS) {
        s_last_ms = millis();
        add_readings(++s_count);
        if (s_count % REPORT_EVERY == 0) {
            Serial.printf("%lu readings, slowest frame %lu us\n", static_cast<unsigned long>(s_count),
                          static_cast<unsigned long>(s_slowest_us));
            s_slowest_us = 0;
        }
    }
    const uint32_t start = micros();
    ui_handler(display);
    s_slowest_us = max(s_slowest_us, static_cast<uint32_t>(micros() - start));
}
