/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/plain_binding.cpp
 *
 * Purpose: A number bound to text with no format, which needs no printf.
 *
 * Description: Must link exactly what expected_features.txt lists for it.
 *
 * Implements:
 * - use_feature(): A number bound to text with no format, which needs no printf
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
    static u8g2gl_label label;
    static u8g2gl_subject_int subject;
    label.bind_text(&subject);
}
