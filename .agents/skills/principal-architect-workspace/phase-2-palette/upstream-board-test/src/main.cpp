/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-2-palette/upstream-board-test/src/main.cpp
 *
 * Purpose: Tries our two U8g2 fixes on the ESP32-S3-Nano and its 256x64 SSD1322.
 *          It uses plain U8g2, without U8G2GL. README.md says what to look for.
 *
 * Description: Three pages. The button on D9, the encoder's push on D4 or n in a
 *              serial monitor shows the next. Built with the patched U8g2, it shows
 *              the fixes; built with the released one, the faults.
 *
 * Exports:
 * - setup():  Starts the display and shows the first page
 * - loop():   Shows the next page when asked
 */
#include <Arduino.h>
#include <U8g2lib.h>

static const uint8_t DISPLAY_CS = D7;
static const uint8_t DISPLAY_DC = D6;
static const uint8_t BUTTON_NEXT = D9;
static const uint8_t ENCODER_PUSH = D4;

// One panel, driven two ways: with a whole frame in RAM, and eight rows at a time.
U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI whole(U8G2_R0, DISPLAY_CS, DISPLAY_DC, U8X8_PIN_NONE);
U8G2_SSD1322_NHD_256X64_1_4W_HW_SPI paged(U8G2_MIRROR_VERTICAL, DISPLAY_CS, DISPLAY_DC, U8X8_PIN_NONE);

// draw_shapes
// Every curved shape, across the edge of whatever is under it.
static void draw_shapes(U8G2& u8g2) {
    u8g2.drawCircle(20, 32, 16);
    u8g2.drawDisc(58, 32, 16);
    u8g2.drawEllipse(98, 32, 18, 12);
    u8g2.drawFilledEllipse(140, 32, 18, 12);
    u8g2.drawRFrame(164, 16, 24, 32, 7);
    u8g2.drawRBox(194, 16, 24, 32, 7);
    u8g2.drawArc(238, 32, 14, 20, 150);
}

// show_curves
// The shapes inverted over a lit band: once to see them, twice to undo them.
static void show_curves(uint8_t times) {
    whole.clearBuffer();
    whole.setDrawColor(1);
    whole.drawBox(0, 32, 256, 24);
    whole.setDrawColor(2);
    for (uint8_t i = 0; i < times; ++i) {
        draw_shapes(whole);
    }
    whole.setDrawColor(1);
    whole.sendBuffer();
}

// show_mirrored
// A picture that is not the same upside down, mirrored eight rows at a time.
static void show_mirrored() {
    paged.firstPage();
    do {
        paged.drawFrame(0, 0, 256, 64);
        paged.setFont(u8g2_font_6x10_tf);
        paged.drawStr(6, 14, "TOP LINE");
        paged.drawStr(100, 36, "MIDDLE");
        paged.drawStr(196, 58, "LAST LINE");
        paged.drawLine(0, 0, 255, 63);
        paged.drawDisc(40, 46, 9);
    } while (paged.nextPage());
}

static uint8_t s_page = 0;

// show_page
// Draws the page that is due, and names it on the serial port.
static void show_page() {
    static const char* const NAMES[] = { "inverted once", "inverted twice", "mirrored, paged" };
    Serial.println(NAMES[s_page]);
    if (s_page == 2) {
        show_mirrored();
    } else {
        show_curves(s_page + 1);
    }
}

void setup() {
    Serial.begin(115200);
    pinMode(BUTTON_NEXT, INPUT_PULLUP);
    pinMode(ENCODER_PUSH, INPUT_PULLUP);
    whole.begin();
    paged.begin();
    show_page();
}

void loop() {
    static bool s_down = false;
    const bool down = digitalRead(BUTTON_NEXT) == LOW || digitalRead(ENCODER_PUSH) == LOW;
    const bool key = Serial.available() > 0 && Serial.read() == 'n';
    if ((down && !s_down) || key) {
        s_page = (s_page + 1) % 3;
        show_page();
    }
    s_down = down;
    delay(20);
}
