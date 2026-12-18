/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/footprint/src/baseline_ssd1322/main.cpp
 * Purpose: The baseline every SSD1322 256x64 SPI (departures) scenario's footprint is measured against
 *          (M-1 WO1). It links what any U8G2 firmware for this panel links,
 *          and no U8G2GL, so a scenario's difference from it is what U8G2GL
 *          and the generated code cost, never U8G2's own cost.
 * Description: Constructs the panel the scenarios declare and draws one
 *              string in u8g2_font_6x10_tr, the font every scenario uses, so
 *              the font's table is counted here and not against U8G2GL.
 *              Built, never flashed: the pins only need to compile.
 */

#include <Arduino.h>
#include <U8g2lib.h>

// --- The scenarios' panel, constructed as their boards would ---
static U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2_R0, 5, 4, U8X8_PIN_NONE);

void setup() {
    display.begin();
    display.setFont(u8g2_font_6x10_tr);
}

void loop() {
    // --- One string per frame: the least a U8G2 firmware does ---
    display.clearBuffer();
    display.drawStr(0, 10, "footprint");
    display.sendBuffer();
}
