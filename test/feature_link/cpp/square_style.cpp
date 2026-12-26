/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/square_style.cpp
 *
 * Purpose: A constant style with a border and no radius, applied in C++.
 *
 * Description: Must link exactly what expected_features.txt lists for it. A frame
 *              is not a rounded frame, so it links none of that drawing.
 *
 * Implements:
 * - use_feature(): Applies a constant style with a square border
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

static constexpr u8g2gl_style framed = u8g2gl_style().with_radius(0).with_border(true);

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
    static u8g2gl_label label;
    label.apply_style(framed);
}
