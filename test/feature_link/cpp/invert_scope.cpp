/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/invert_scope.cpp
 *
 * Purpose: A circle inverted by a C++ call.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A circle inverted by a C++ call
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    for (u8g2gl_invert_scope invert(display); invert.next();) {
        u8g2gl_draw_circle(display, 20, 20, 9, true, U8G2GL_DRAW_SEGMENT_ALL);
    }
}
