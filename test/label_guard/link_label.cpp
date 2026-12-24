/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/label_guard/link_label.cpp
 *
 * Purpose: A whole program with one label, linked against the runtime as a
 *          firmware is, so CTest can look in it for the scrolling class
 *          (check_symbols.cmake). Built twice: with a plain label, which must
 *          link none of it, and with LABEL_CLASS a u8g2gl_scroll_label, which
 *          must, or the check would pass on a program it cannot read.
 *
 * Description: Constructs the label, gives it a text and draws it.
 *
 * Implements:
 * - main(): Draws the label
 */
#include "U8g2lib.h"
#include "widgets/label/u8g2gl_scroll_label.h"

// main
// Every path a design's label takes: set, tick, render, resize.
int main() {
    static LABEL_CLASS label;
    U8G2 display;
    label.set_coords(0, 0, 60, 12);
    label.set_text("One label");
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.tick(0);
    label.render(display);
    label.set_coords(0, 0, 80, 12);
    label.render_animation_update(display, 1);
    return 0;
}
