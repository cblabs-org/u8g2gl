/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/square_boxes.cpp
 *
 * Purpose: Square boxes and frames, many of them.
 *
 * Description: Many, because a compiler may inline a few calls and share one
 *              copy of more; ESP32's does, which test/xtensa/ checks.
 *
 * Implements:
 * - use_feature(): Square boxes and frames, many of them
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    u8g2gl_draw_box(display, 0, 2, 4, 9, false, 0);
    u8g2gl_draw_frame(display, 0, 20, 5, 7);
    u8g2gl_draw_box(display, 1, 2, 5, 9, true, 0);
    u8g2gl_draw_frame(display, 1, 20, 6, 7);
    u8g2gl_draw_box(display, 2, 2, 6, 9, false, 0);
    u8g2gl_draw_frame(display, 2, 20, 7, 7);
    u8g2gl_draw_box(display, 3, 2, 7, 9, true, 0);
    u8g2gl_draw_frame(display, 3, 20, 8, 7);
    u8g2gl_draw_box(display, 4, 2, 8, 9, false, 0);
    u8g2gl_draw_frame(display, 4, 20, 9, 7);
    u8g2gl_draw_box(display, 5, 2, 9, 9, true, 0);
    u8g2gl_draw_frame(display, 5, 20, 10, 7);
    u8g2gl_draw_box(display, 6, 2, 10, 9, false, 0);
    u8g2gl_draw_frame(display, 6, 20, 11, 7);
    u8g2gl_draw_box(display, 7, 2, 11, 9, true, 0);
    u8g2gl_draw_frame(display, 7, 20, 12, 7);
    u8g2gl_draw_box(display, 8, 2, 12, 9, false, 0);
    u8g2gl_draw_frame(display, 8, 20, 13, 7);
    u8g2gl_draw_box(display, 9, 2, 13, 9, true, 0);
    u8g2gl_draw_frame(display, 9, 20, 14, 7);
    u8g2gl_draw_box(display, 10, 2, 14, 9, false, 0);
    u8g2gl_draw_frame(display, 10, 20, 15, 7);
    u8g2gl_draw_box(display, 11, 2, 15, 9, true, 0);
    u8g2gl_draw_frame(display, 11, 20, 16, 7);
}
