/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/dispatch.cpp
 *
 * Purpose: A hand-written focus ring, and an input event delivered to it.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A hand-written focus ring, and an input event delivered to it
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

static const u8g2gl_focus_stop s_ring[] = {{nullptr, 0}};
static constexpr u8g2gl_screen_input s_input(s_ring, 1, true);

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    static u8g2gl_screen_desc with_input = *screen.desc;
    with_input.input = &s_input;
    screen.desc = &with_input;
    u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW);
}
