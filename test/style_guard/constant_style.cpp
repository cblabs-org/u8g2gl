/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/style_guard/constant_style.cpp
 *
 * Purpose: The other two programs' control: the fix their messages name,
 *          which must compile. A harness that could not build at all would
 *          otherwise look like a refusal.
 *
 * Description: The same properties in a constant style, and a variable one.
 *
 * Implements:
 * - main(): Applies both
 */
#include "widgets/label/u8g2gl_label.h"

// main
// The accepted calls.
int main() {
    static constexpr uint8_t font[] = {0};
    static constexpr u8g2gl_style fixed = u8g2gl_style().with_font(font).with_align(U8G2GL_ALIGN_RIGHT);
    static u8g2gl_style variable;
    u8g2gl_label label;
    label.apply_style(fixed);
    label.apply_style(variable);
    label.clear_style();
    return 0;
}
