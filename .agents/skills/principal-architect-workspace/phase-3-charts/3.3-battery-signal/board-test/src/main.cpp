/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.3-battery-signal/board-test/src/main.cpp
 *
 * Purpose: Shows the battery and the signal at three sizes each on the 256x64
 *          SSD1322, sweeping through every look, beside the real strength of the
 *          strongest Wi-Fi network in the room. README.md beside this project
 *          says what should happen.
 *
 * Description: Scans for networks and joins none, so it holds no password. Needs
 *              no controls.
 *
 * Exports:
 * - setup(): Starts the display and the Wi-Fi radio
 * - loop():  Sweeps the made-up values, and follows one real network
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include <WiFi.h>
#include <string.h>
#include <u8g2gl.h>
#include "ui.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC);

// ─── The values ─────────────────────────────────────────────────────────────

static const uint32_t BATTERY_MS = 150;  // between percentages
static const uint32_t SIGNAL_MS = 400;   // between made-up strengths
static const uint32_t SCAN_MS = 5000;    // between scans, each of which takes up to 4 s
static const uint8_t MISSES_ALLOWED = 5; // scans without the network before it counts as gone

static uint32_t now_ms() {
    return millis();
}

// sweep_battery
// -1 to 100 and round again, every second time charging.
static void sweep_battery() {
    static int32_t s_percent = -1;
    static bool s_charging = false;
    if (++s_percent > 100) {
        s_percent = -1;
        s_charging = !s_charging;
        ui_set_plugged_in(s_charging);
    }
    ui_set_sweep(s_percent);
}

// sweep_signal
// From too weak to full, then 0, which is no connection.
static void sweep_signal() {
    static int32_t s_dbm = -95;
    ui_set_made_up(s_dbm);
    s_dbm = s_dbm == 0 ? -95 : s_dbm >= -45 ? 0 : s_dbm + 1;
}

// follow_network
// The strength of the strongest network of the first scan, at every scan after
// it. They start SCAN_MS apart: one started as soon as the last is reported
// cuts that one off in the radio, and every scan after it then finds nothing,
// hundreds of times a second. A scan often misses a network that is still there, and one reading may be
// 10 dB from the next, so a missed scan keeps the last strength, and each new
// one moves it by a quarter of the difference. 0 after MISSES_ALLOWED in a row.
// Prints what was heard, what is shown, and how often the step has changed.
static void follow_network() {
    static uint8_t s_address[6] = {};
    static bool s_chosen = false;
    static uint8_t s_misses = 0;
    static int32_t s_shown = 0;
    static uint32_t s_scans = 0;
    static uint32_t s_changes = 0;
    static uint32_t s_started_ms = 0;
    static bool s_started = false;
    if (s_started && millis() - s_started_ms < SCAN_MS) {
        return;
    }
    const int found = WiFi.scanComplete();
    if (found == WIFI_SCAN_RUNNING) {
        return;
    }
    s_started = true;
    s_started_ms = millis();
    int32_t heard = 0;
    for (int i = 0; i < found; ++i) {
        if (!s_chosen || memcmp(s_address, WiFi.BSSID(i), sizeof(s_address)) == 0) {
            // A scan lists the strongest first.
            memcpy(s_address, WiFi.BSSID(i), sizeof(s_address));
            s_chosen = true;
            heard = WiFi.RSSI(i);
            break;
        }
    }
    if (found >= 0) {
        if (heard != 0) {
            s_misses = 0;
            s_shown = s_shown == 0 ? heard : (3 * s_shown + heard - 2) / 4;  // rounded; both are negative
        } else if (s_misses < MISSES_ALLOWED && ++s_misses == MISSES_ALLOWED) {
            s_shown = 0;
        }
        const int8_t before = ui_status_real.get_level();
        ui_set_real_wifi(s_shown);
        ++s_scans;
        s_changes += before != ui_status_real.get_level() ? 1 : 0;
        Serial.printf("%lu s: heard %ld, shown %ld dBm, step %d; %lu changes in %lu scans\n",
                      static_cast<unsigned long>(millis() / 1000), static_cast<long>(heard), static_cast<long>(s_shown),
                      ui_status_real.get_level(), static_cast<unsigned long>(s_changes), static_cast<unsigned long>(s_scans));
    }
    WiFi.scanDelete();
    WiFi.scanNetworks(true);  // returns at once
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
    u8g2gl_set_active_screen(&ui_screen_status);  // without this, nothing is drawn
    WiFi.mode(WIFI_STA);
}

void loop() {
    static uint32_t s_battery_ms = 0;
    static uint32_t s_signal_ms = 0;
    const uint32_t now = millis();
    if (now - s_battery_ms >= BATTERY_MS) {
        s_battery_ms = now;
        sweep_battery();
    }
    if (now - s_signal_ms >= SIGNAL_MS) {
        s_signal_ms = now;
        sweep_signal();
    }
    follow_network();
    ui_handler(display);
}
