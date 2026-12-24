/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/label_guard/plain_scroll.cpp
 *
 * Purpose: The program that must NOT compile: it tells a u8g2gl_label, which
 *          has no scrolling code, to scroll. CTest builds it and passes only on
 *          the message that names the fix (test/CMakeLists.txt), so a plain
 *          label can never quietly ignore the mode.
 *
 * Description: One scrolling mode set on a plain label.
 *
 * Implements:
 * - main(): Sets the mode
 */
#include "widgets/label/u8g2gl_label.h"

// main
// The refused call.
int main() {
    u8g2gl_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    return 0;
}
