/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/style_guard/temporary_style.cpp
 *
 * Purpose: A program that must NOT compile: it applies a style that is gone
 *          by the end of the line, which the label would go on reading.
 *
 * Description: A temporary passed to apply_style().
 *
 * Implements:
 * - main(): Applies it
 */
#include "widgets/label/u8g2gl_label.h"

// main
// The refused call.
int main() {
    u8g2gl_label label;
    label.apply_style(u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT));
    return 0;
}
