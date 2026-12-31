/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-2-palette/2.4-checkbox-adjusting/board-test/src/main.cpp
 *
 * Purpose: Tries adjusting a value, and the checkbox, on the ESP32-S3-Nano and
 *          its 256x64 SSD1322. README.md beside this project says what to press
 *          and what should happen.
 *
 * Description: An encoder, three buttons and the keyboard of a serial monitor
 *              all work at once, so whatever is not wired can be left out: every
 *              pin is pulled up, and an unconnected one reads as not pressed.
 *              Pins are named by D number, because this board can be built to
 *              count them either way.
 *
 * Exports:
 * - on_input():  The design's callback: shows which event an element ran
 * - setup():     Starts the display, the inputs and the first screen
 * - loop():      Reads the inputs, reports the state and draws
 */
#include <Arduino.h>
#include <U8g2lib.h>
#include "u8g2gl_generated_config.h"
#include <u8g2gl.h>
#include "ui.hpp"
#include "widgets/wd_volume/wd_volume.hpp"

// ─── Wiring: change these to match the board ────────────────────────────────

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;

static const uint8_t ENCODER_A = D2;
static const uint8_t ENCODER_B = D3;
static const uint8_t ENCODER_PUSH = D4;
static const int8_t ENCODER_STEPS_PER_CLICK = 4;  // 2 for some encoders

static const uint8_t BUTTON_PREVIOUS = D8;
static const uint8_t BUTTON_NEXT = D9;
static const uint8_t BUTTON_PRESS = D5;

static const uint32_t BOUNCE_MS = 30;
static const uint32_t LONG_PRESS_MS = 700;

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, U8X8_PIN_NONE);

// The runtime asks for the time through this.
static uint32_t now_ms() {
    return millis();
}

// ─── What happened, on the display and on the serial port ───────────────────

static char s_last[40] = "-";
static unsigned s_event_count = 0;
static int32_t s_level = 5;  // the volume the design starts with

// on_input
// Shows the event an element ran. The number tells two alike apart.
void on_input(u8g2gl_obj&, u8g2gl_trigger_t trigger) {
    const char* name = trigger == U8G2GL_TRIGGER_PRESS        ? "press"
                       : trigger == U8G2GL_TRIGGER_LONG_PRESS ? "long press"
                                                              : "value changed";
    if (trigger == U8G2GL_TRIGGER_VALUE_CHANGED) {
        const u8g2gl_obj* focused = u8g2gl_get_focused();
        if (focused == &ui_main_volume) s_level = ui_main_volume.get_level();
        if (focused == &ui_alone_solo) s_level = ui_alone_solo.get_level();
        ui_main_volume.set_level(s_level);  // both screens show the one level
        ui_alone_solo.set_level(s_level);
        ui_set_level(s_level);
    }
    snprintf(s_last, sizeof(s_last), "%u %s", ++s_event_count, name);
    ui_set_last(s_last);
    Serial.printf("  event %s, level %ld\n", s_last, static_cast<long>(s_level));
}

// report_mode
// Shows whether the focused element is being adjusted, when that changes.
static void report_mode() {
    static int8_t s_shown = -1;
    const u8g2gl_obj* focused = u8g2gl_get_focused();
    const int8_t adjusting = focused != nullptr && focused->is_adjusting() ? 1 : 0;
    if (adjusting != s_shown) {
        s_shown = adjusting;
        ui_set_mode(adjusting != 0 ? "Adjusting" : "Moving");
        Serial.println(adjusting != 0 ? "  adjusting" : "  moving");
    }
}

// send
// Gives the runtime one input event, and names it on the serial port.
static void send(u8g2gl_event_t event, const char* name) {
    Serial.println(name);
    ui_dispatch(event);
    report_mode();
}

// ─── Inputs ─────────────────────────────────────────────────────────────────

static volatile int32_t s_encoder_steps = 0;
static volatile uint8_t s_encoder_state = 3;

// on_encoder_edge
// Counts quarter steps. A bounce goes there and back, so it cancels itself.
static void IRAM_ATTR on_encoder_edge() {
    static const DRAM_ATTR int8_t STEP[16] = { 0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0 };
    const uint8_t now = static_cast<uint8_t>((digitalRead(ENCODER_A) << 1) | digitalRead(ENCODER_B));
    s_encoder_steps = s_encoder_steps + STEP[(s_encoder_state << 2) | now];
    s_encoder_state = now;
}

// read_encoder
// Sends one event for each click the encoder has turned since the last call.
static void read_encoder() {
    static int32_t s_used = 0;
    while (s_encoder_steps - s_used >= ENCODER_STEPS_PER_CLICK) {
        s_used += ENCODER_STEPS_PER_CLICK;
        send(U8G2GL_EVENT_ENCODER_CW, "encoder next");
    }
    while (s_used - s_encoder_steps >= ENCODER_STEPS_PER_CLICK) {
        s_used -= ENCODER_STEPS_PER_CLICK;
        send(U8G2GL_EVENT_ENCODER_CCW, "encoder previous");
    }
}

// A button between its pin and GND. One with a long event sends its short event
// when it is let go, because until then the press may still become a long one.
struct push_button {
    uint8_t pin;
    u8g2gl_event_t event;
    u8g2gl_event_t long_event;  // U8G2GL_EVENT_NONE sends event as it goes down
    const char* name;
    bool down;
    bool long_sent;
    uint32_t changed_ms;
};

static push_button s_buttons[] = {
    { ENCODER_PUSH, U8G2GL_EVENT_ENCODER_CLICK, U8G2GL_EVENT_ENCODER_LONG_CLICK, "encoder press", false, false, 0 },
    { BUTTON_PRESS, U8G2GL_EVENT_BUTTON_PRESS, U8G2GL_EVENT_BUTTON_LONG_PRESS, "button press", false, false, 0 },
    { BUTTON_NEXT, U8G2GL_EVENT_BUTTON_NEXT, U8G2GL_EVENT_NONE, "button next", false, false, 0 },
    { BUTTON_PREVIOUS, U8G2GL_EVENT_BUTTON_PREV, U8G2GL_EVENT_NONE, "button previous", false, false, 0 },
};

// read_buttons
// Sends what each button did: a press, or a long one while it is still held.
static void read_buttons() {
    const uint32_t now = millis();
    for (push_button& button : s_buttons) {
        const bool has_long = button.long_event != U8G2GL_EVENT_NONE;
        const bool down = digitalRead(button.pin) == LOW;
        if (down != button.down && now - button.changed_ms >= BOUNCE_MS) {
            button.down = down;
            button.changed_ms = now;
            if (down ? !has_long : has_long && !button.long_sent) {
                send(button.event, button.name);
            }
            button.long_sent = false;
        } else if (down && button.down && has_long && !button.long_sent && now - button.changed_ms >= LONG_PRESS_MS) {
            button.long_sent = true;
            Serial.print("long ");
            send(button.long_event, button.name);
        }
    }
}

// read_keys
// The same events from a serial monitor: n, p, space (or e) and l.
static void read_keys() {
    while (Serial.available() > 0) {
        switch (Serial.read()) {
            case 'n': send(U8G2GL_EVENT_BUTTON_NEXT, "key next"); break;
            case 'p': send(U8G2GL_EVENT_BUTTON_PREV, "key previous"); break;
            case 'e':
            case ' ': send(U8G2GL_EVENT_BUTTON_PRESS, "key press"); break;
            case 'l': send(U8G2GL_EVENT_BUTTON_LONG_PRESS, "key long press"); break;
            default: break;
        }
    }
}

// ─── The sketch ─────────────────────────────────────────────────────────────

void setup() {
    // --- Step 1: The serial port and the display ---
    Serial.begin(115200);
    display.begin();
    if (!ui_display_matches(display)) {
        Serial.println("The display is not the one this was generated for.");
    }

    // --- Step 2: The inputs ---
    pinMode(ENCODER_A, INPUT_PULLUP);
    pinMode(ENCODER_B, INPUT_PULLUP);
    s_encoder_state = static_cast<uint8_t>((digitalRead(ENCODER_A) << 1) | digitalRead(ENCODER_B));
    attachInterrupt(digitalPinToInterrupt(ENCODER_A), on_encoder_edge, CHANGE);
    attachInterrupt(digitalPinToInterrupt(ENCODER_B), on_encoder_edge, CHANGE);
    for (const push_button& button : s_buttons) {
        pinMode(button.pin, INPUT_PULLUP);
    }

    // --- Step 3: The first screen ---
    u8g2gl_set_tick_cb(now_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
    report_mode();
    Serial.println("Ready. Keys: n next, p previous, space press, l long press.");
}

void loop() {
    read_encoder();
    read_buttons();
    read_keys();
    ui_handler(display);
}
