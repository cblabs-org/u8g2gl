/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/wall_clock.cpp
 *
 * Purpose: The wall clock, which runs on a timer.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): The wall clock, which runs on a timer
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
    static u8g2gl_wall_clock wall_clock;
    static u8g2gl_subject_time subject;
    u8g2gl_wall_clock_init(&wall_clock, &subject, [](uint32_t*, uint16_t*) { return false; });
}
