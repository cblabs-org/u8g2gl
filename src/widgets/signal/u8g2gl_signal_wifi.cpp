/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/signal/u8g2gl_signal_wifi.cpp
 *
 * Purpose: A signal as a fan, in a file of its own so that firmware with none
 *          does not hold it.
 *
 * Description: The drawing, and the constant that names it
 *
 * Implements:
 * - draw_fan(): The drawing
 * - u8g2gl_signal_wifi: A dot with up to three arcs over it
 */
#include "widgets/signal/u8g2gl_signal.h"
#include "draw/u8g2gl_draw.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// draw_fan
// The arcs are a quarter of a circle, so the fan is about 7 high for each 10
// wide; it is drawn as large as fits, in the middle. Distances are in half
// pixels, which lets its centre line fall between two columns.
//   level — how many parts are lit, the dot first, or -1
void draw_fan(U8G2& display, int16_t x, int16_t y, int16_t width, int16_t height, int8_t level) {
    // --- Step 1: Its size, and those of its dot and arcs ---
    const int16_t widest = static_cast<int16_t>((static_cast<int32_t>(width) * 23 + 16) / 32);
    const int16_t radius = height < widest ? height : widest;
    const int16_t pitch = static_cast<int16_t>(radius < 7 ? 2 : (radius + 1) / 4);  // from one arc to the next
    const int16_t thick = static_cast<int16_t>(pitch / 2);
    int16_t dot = static_cast<int16_t>(radius - 3 * pitch);
    dot = dot < 1 ? 1 : (dot > pitch ? pitch : dot);
    const int16_t bottom = static_cast<int16_t>(y + (height + radius) / 2 - 1);

    // --- Step 2: Each row from the bottom, in runs of lit pixels ---
    const int8_t lit_parts = level < 1 ? 1 : level;
    for (int16_t up = 0; up < radius; ++up) {
        int16_t run = 0;
        for (int16_t across = 0; across <= width; ++across) {
            const int32_t dx = 2 * across - (width - 1);
            const int32_t dy = 2 * up + 1 - dot;
            const int32_t squared = dx * dx + dy * dy;
            bool lit = across < width && squared <= static_cast<int32_t>(dot) * dot + 1;
            if (!lit && across < width && dy > 0 && (dx < 0 ? -dx : dx) <= dy + 1) {
                for (int8_t part = 1; part < lit_parts; ++part) {
                    const int32_t outer = 2 * (radius - (3 - part) * pitch) - dot;
                    const int32_t inner = outer - 2 * thick;
                    lit = lit || (squared < outer * outer + outer && squared >= inner * inner + inner);
                }
            }
            if (lit) {
                ++run;
            } else if (run > 0) {
                u8g2gl_draw_hline(display, static_cast<int16_t>(x + across - run), static_cast<int16_t>(bottom - up), run);
                run = 0;
            }
        }
    }

    // --- Step 3: A cross beside the dot when the strength is not known ---
    if (level < 0) {
        const int16_t size = static_cast<int16_t>(radius / 2 | 1);
        u8g2gl_signal_cross(display, static_cast<int16_t>(x + width - size), static_cast<int16_t>(bottom - size + 1), size);
    }
}

}  // namespace

const u8g2gl_signal_type u8g2gl_signal_wifi = {&draw_fan};
