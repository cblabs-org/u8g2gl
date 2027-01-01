/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/icon_menu_images.cpp
 *
 * Purpose: An icon menu of images, which links neither what draws a font's icons
 *          nor the dots.
 *
 * Description: A use_feature() for the link guard (expected_features.txt).
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

extern const uint8_t link_icon[];
const uint8_t link_icon[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    static u8g2gl_icon_menu menu;
    menu.set_coords(0, 0, 64, 32);
    menu.set_options("Clock");
    menu.set_images(u8g2gl_images_of<8, 8, link_icon>::value);
    menu.render(display);
}
