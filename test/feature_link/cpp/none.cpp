/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/none.cpp
 *
 * Purpose: Firmware that uses no optional feature.
 *
 * Description: Linked with each framework class in turn, so what is in the
 *              program is what that class brings.
 *
 * Implements:
 * - use_feature(): Firmware that uses no optional feature
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
}
