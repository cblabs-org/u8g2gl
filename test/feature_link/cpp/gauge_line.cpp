/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/gauge_line.cpp
 *
 * Purpose: A gauge shown as a needle one pixel wide.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A gauge shown as a needle one pixel wide
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

static u8g2gl_gauge s_gauge;

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    s_gauge.set_coords(0, 0, 32, 32);
    s_gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_line>::value);
    s_gauge.render(display);
}
