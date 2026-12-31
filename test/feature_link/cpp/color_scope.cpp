/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/color_scope.cpp
 *
 * Purpose: A box drawn in its own colour by a C++ call, which needs nothing optional.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A box drawn in its own colour by a C++ call, which needs nothing optional
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    const u8g2gl_color_scope color(display, U8G2GL_COLOR_XOR);
    u8g2gl_draw_box(display, 0, 0, 20, 12, true, 0);
}
