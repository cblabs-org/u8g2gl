/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.5-spinner/board-test/src/main.cpp
 *
 * Purpose: Turns both kinds of spinner on the 256x64 SSD1322 at three speeds,
 *          then hides them, then does a job in parts and a job in one go.
 *          README.md beside this project says what should happen.
 *
 * Description: Sleeps for as long as ui_handler() says, as a sketch may, so
 *              that a wrong answer shows as a spinner that stops. Needs no controls.
 *
 * Exports:
 * - setup(): Starts the display
 * - loop():  Goes through the phases, and prints the frames of each
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include <u8g2gl.h>
#include "ui.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC);

// ─── The time of the frames ─────────────────────────────────────────────────

static const uint32_t DRAWN_US = 2000;  // a call that took longer drew a frame

static uint32_t s_calls = 0;
static uint32_t s_frames = 0;
static uint32_t s_slowest_us = 0;

static uint32_t now_ms() {
    return millis();
}

// run_ui
// Calls ui_handler(), counting the frames it draws.
// Returns how long it says the loop may sleep.
static uint32_t run_ui() {
    const uint32_t start = micros();
    const uint32_t sleep_ms = ui_handler(display);
    const uint32_t took = micros() - start;
    ++s_calls;
    if (took > DRAWN_US) {
        ++s_frames;
        if (took > s_slowest_us) {
            s_slowest_us = took;
        }
    }
    return sleep_ms;
}

// begin_phase
//   name — shown, and printed by report()
static const char* s_phase = "";
static void begin_phase(const char* name) {
    s_phase = name;
    ui_set_phase(name);
    run_ui();
    s_calls = 0;
    s_frames = 0;
    s_slowest_us = 0;
}

static void report() {
    Serial.printf("%s: %lu frames in %lu calls, slowest %lu us\n", s_phase, static_cast<unsigned long>(s_frames),
                  static_cast<unsigned long>(s_calls), static_cast<unsigned long>(s_slowest_us));
}

// wait
// Keeps the screen running for a time, asleep whenever it may be.
//   ms — how long
static void wait(uint32_t ms) {
    const uint32_t start = millis();
    while (millis() - start < ms) {
        const uint32_t left = ms - (millis() - start);
        const uint32_t sleep_ms = run_ui();
        delay(sleep_ms < left ? sleep_ms : left);
    }
}

// set_turn
//   ms — how long a turn takes, for all of them
static void set_turn(uint16_t ms) {
    u8g2gl_spinner* const all[] = {&ui_main_dots,   &ui_main_arc,    &ui_main_dots_24, &ui_main_arc_24,
                                   &ui_main_dots_12, &ui_main_arc_12, &ui_main_dots_9};
    for (u8g2gl_spinner* spinner : all) {
        spinner->set_turn_duration_ms(ms);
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
    // --- Step 1: Three speeds ---
    const struct {
        const char* name;
        uint16_t turn_ms;
    } speeds[] = {{"1. One turn a second", 1000}, {"2. Fast: 0.4 s a turn", 400}, {"3. Slow: 3 s a turn", 3000}};
    for (const auto& speed : speeds) {
        set_turn(speed.turn_ms);
        begin_phase(speed.name);
        wait(8000);
        report();
    }
    set_turn(1000);

    // --- Step 2: Hidden by their container, and back ---
    ui_set_busy(false);
    begin_phase("4. Hidden: nothing to draw");
    wait(5000);
    report();
    ui_set_busy(true);
    begin_phase("5. Back");
    wait(4000);
    report();

    // --- Step 3: A job in parts, then one that blocks ---
    begin_phase("6. A job in 100 parts");
    for (uint8_t part = 0; part < 100; ++part) {
        delay(40);  // one part of the job
        run_ui();
    }
    report();
    begin_phase("7. A job that blocks");
    delay(4000);
    report();
}
