/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/icon_menu_glyphs.cpp
 *
 * Purpose: An icon menu of a font's icons with dots, which links nothing for
 *          images.
 *
 * Description: A use_feature() for the link guard (expected_features.txt).
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"


void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    static u8g2gl_icon_menu menu;
    menu.set_coords(0, 0, 64, 32);
    menu.set_options("Clock");
    menu.set_glyphs("a");
    menu.set_icon_font(u8g2_font_5x8_tf);
    menu.set_dots(true);
    menu.render(display);
}
