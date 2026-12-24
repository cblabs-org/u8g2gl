/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/arduino_library/HostSketch/HostSketch.ino
 * Purpose: The sketch the Arduino library is checked with. On this Mac the
 *          host compile test (scripts/build-arduino-library.mjs
 *          --host-compile) compiles it with only the library's src/, U8g2's
 *          and a stub core on the include path; on a good connection the
 *          same file is compiled by arduino-cli for esp32:esp32:esp32 against
 *          the installed ZIP (docs/RELEASING.md). It is written as a user's
 *          first hand-written sketch would be: the umbrella header, one
 *          display, one label, the handler in loop().
 *
 * Description: Includes only <U8g2lib.h> and <u8g2gl.h>, as a sketch does,
 *              so a header the library's src/ does not carry fails here.
 *
 * Implements:
 * - display:     The panel, an SSD1306 128x64 over hardware I2C
 * - greeting:    One label on one screen
 * - screen_objs: The screen's flat object array
 * - render():    Draw the screen's one object, as a generated render function does
 * - screen:      The screen
 * - setup():     Start the panel, lay out the label, activate the screen
 * - loop():      Run the handler, then wait for the deadline it returns
 */
#include <U8g2lib.h>
#include <u8g2gl.h>

U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2_R0);

u8g2gl_label greeting;
u8g2gl_obj* screen_objs[] = {&greeting};

void render(U8G2& panel) {
    u8g2gl_render_object(panel, screen_objs, nullptr, 0);
}

// The screen's constant part, in flash, and the screen itself. A sketch this
// small sets up its label in setup() and needs none of the other functions.
constexpr u8g2gl_screen_desc screen_desc = {
    screen_objs, nullptr, 1, nullptr, nullptr, nullptr, nullptr, render,
};
u8g2gl_screen screen(screen_desc);

void setup() {
    display.begin();
    u8g2gl_set_tick_cb([]() -> uint32_t { return static_cast<uint32_t>(millis()); });
    greeting.set_coords(0, 0, 128, 16);
    greeting.set_text("Hello, U8G2GL");
    u8g2gl_set_active_screen(&screen);
}

void loop() {
    const uint32_t idle_ms = ui_handler(display);
    delay(idle_ms < 50 ? idle_ms : 50);
}
