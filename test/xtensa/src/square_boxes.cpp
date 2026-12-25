/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/xtensa/src/square_boxes.cpp
 *
 * Purpose: Many square boxes and frames, drawn as generated code and a C++
 *          widget draw them, for check_square_boxes.sh to look in. ESP32's GCC
 *          once stopped inlining u8g2gl_draw_box() at the third call, so such a
 *          screen linked U8G2's circle code with nothing rounded on it. No host
 *          compiler tried did the same, so it is checked with this one.
 *
 * Description: Compiled with the rest of the project and never called, so it
 *              adds nothing to the firmware. Only its object file is read.
 *
 * Implements:
 * - square_boxes(): Twelve boxes and eight frames, every radius 0
 */
#include <U8g2lib.h>
#include "draw/u8g2gl_draw.h"

// square_boxes
// Every call differs, so the compiler cannot fold two into one.
//   display — U8G2 display driver instance
void square_boxes(U8G2& display) {
    // --- Step 1: Boxes, spelled as the generator spells <u8g2gl_box> ---
    u8g2gl_draw_box(display, 0, 0, 10, 4, false, 0);
    u8g2gl_draw_box(display, 9, 3, 11, 5, true, 0);
    u8g2gl_draw_box(display, 18, 6, 12, 6, true, 0);
    u8g2gl_draw_box(display, 27, 9, 13, 7, false, 0);
    u8g2gl_draw_box(display, 36, 12, 14, 8, true, 0);
    u8g2gl_draw_box(display, 45, 15, 15, 9, true, 0);
    u8g2gl_draw_box(display, 54, 18, 16, 10, false, 0);
    u8g2gl_draw_box(display, 63, 21, 17, 11, true, 0);
    u8g2gl_draw_box(display, 72, 24, 18, 12, true, 0);
    u8g2gl_draw_box(display, 81, 27, 19, 13, false, 0);
    u8g2gl_draw_box(display, 90, 30, 20, 14, true, 0);
    u8g2gl_draw_box(display, 99, 33, 21, 15, true, 0);

    // --- Step 2: Frames, as a C++ widget draws them, with no radius ---
    u8g2gl_draw_frame(display, 0, 0, 12, 6);
    u8g2gl_draw_frame(display, 7, 5, 13, 7);
    u8g2gl_draw_frame(display, 14, 10, 14, 8);
    u8g2gl_draw_frame(display, 21, 15, 15, 9);
    u8g2gl_draw_frame(display, 28, 20, 16, 10);
    u8g2gl_draw_frame(display, 35, 25, 17, 11);
    u8g2gl_draw_frame(display, 42, 30, 18, 12);
    u8g2gl_draw_frame(display, 49, 35, 19, 13);
}
