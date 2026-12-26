/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/unused_style.cpp
 *
 * Purpose: A constant style, rounded and with a font of its own, that
 *          nothing applies.
 *
 * Description: Declared as ui.hpp declares a design's styles, so the linker
 *              and not the compiler is what drops it. Must leave neither its
 *              font nor the rounded drawing in the program.
 *
 * Implements:
 * - use_feature(): Applies no style
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

extern const u8g2gl_style never_applied;
constexpr u8g2gl_style never_applied = u8g2gl_style().with_font(u8g2_font_10x20_tr).with_radius(4);

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
}
