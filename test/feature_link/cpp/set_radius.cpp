/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/set_radius.cpp
 *
 * Purpose: A corner radius given to an object in C++.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A corner radius given to an object in C++
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
    static u8g2gl_label label;
    label.set_radius(2);
}
