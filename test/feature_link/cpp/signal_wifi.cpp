/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/signal_wifi.cpp
 *
 * Purpose: A signal as a fan, which links no bars.
 *
 * Description: A use_feature() for the link guard (expected_features.txt).
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    static u8g2gl_signal signal;
    signal.set_coords(0, 0, 16, 12);
    signal.set_type(u8g2gl_signal_wifi);
    signal.set_value(-60);
    signal.render(display);
}
