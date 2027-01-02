/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.4-icon-menu/board-test/src/main.cpp
 *
 * Purpose: Turns an icon menu on the 256x64 SSD1322 in three ways, one after
 *          another: jumping, sliding, and sliding while turned fast. README.md
 *          beside this project says what should happen.
 *
 * Description: Sends the events an encoder would, so it needs no controls.
 *
 * Exports:
 * - setup(): Starts the display
 * - loop():  Turns and presses, and prints the time of the frames
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include <u8g2gl.h>
#include "ui.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC);

// ─── The three ways ─────────────────────────────────────────────────────────

/** One way of turning the menu. */
struct way {
    const char* name;    ///< Shown, and printed
    uint16_t slide_ms;   ///< animate_duration_ms
    uint16_t turn_ms;    ///< Between two turns
};

static const way WAYS[] = {{"Jump", 0, 1000}, {"Slide", 150, 1000}, {"Slide, fast", 150, 90}};
static const uint8_t TURNS = 12;        // in each way
static const uint32_t DRAWN_US = 2000;  // a call that took longer drew a frame

static uint32_t now_ms() {
    return millis();
}

// ─── The time of the frames ─────────────────────────────────────────────────

static uint32_t s_frames = 0;
static uint32_t s_slowest_us = 0;

// run_ui
// Calls ui_handler(), counting the frames it draws.
static void run_ui() {
    const uint32_t start = micros();
    ui_handler(display);
    const uint32_t took = micros() - start;
    if (took > DRAWN_US) {
        ++s_frames;
        if (took > s_slowest_us) {
            s_slowest_us = took;
        }
    }
}

// wait
// Keeps the screen running for a time.
//   ms — how long
static void wait(uint32_t ms) {
    const uint32_t start = millis();
    while (millis() - start < ms) {
        run_ui();
    }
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
    u8g2gl_set_active_screen(&ui_screen_main);  // without this, nothing is drawn
}

void loop() {
    for (const way& how : WAYS) {
        ui_set_phase(how.name);
        ui_main_turned.set_animate_duration_ms(how.slide_ms);
        wait(1500);
        s_frames = 0;
        s_slowest_us = 0;
        for (uint8_t i = 0; i < TURNS; ++i) {
            ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
            wait(how.turn_ms);
        }
        wait(500);
        Serial.printf("%s: %lu frames for %u turns, slowest %lu us\n", how.name, static_cast<unsigned long>(s_frames),
                      TURNS, static_cast<unsigned long>(s_slowest_us));
        // One more, and choose it: the right half follows.
        ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
        wait(1000);
        ui_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
        wait(1500);
    }
}
