/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/rounded_box.cpp
 *
 * Purpose: A rounded box drawn by a C++ call.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A rounded box drawn by a C++ call
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    u8g2gl_draw_box(display, 0, 0, 20, 12, true, 3);
}
