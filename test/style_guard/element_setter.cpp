/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/style_guard/element_setter.cpp
 *
 * Purpose: A program that must NOT compile: it sets a font on a label, as
 *          elements once let it. CTest builds it and passes only on the message
 *          that names the fix (test/CMakeLists.txt).
 *
 * Description: One removed setter called on a label.
 *
 * Implements:
 * - main(): Calls it
 */
#include "widgets/label/u8g2gl_label.h"

// main
// The refused call.
int main() {
    static const uint8_t font[] = {0};
    u8g2gl_label label;
    label.set_font(font);
    return 0;
}
