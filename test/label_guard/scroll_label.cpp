/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/label_guard/scroll_label.cpp
 *
 * Purpose: plain_scroll.cpp's control: the fix its message names, which must
 *          compile. A harness that could not build at all would otherwise look
 *          like a refusal.
 *
 * Description: Every mode set on a scrolling label, and both still modes on a
 *              plain one.
 *
 * Implements:
 * - main(): Sets the modes
 */
#include "widgets/label/u8g2gl_scroll_label.h"

// main
// The accepted calls.
int main() {
    u8g2gl_scroll_label scrolling;
    scrolling.set_long_mode(U8G2GL_LONG_SCROLL);
    scrolling.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    scrolling.set_long_mode(U8G2GL_LONG_DOTS);
    scrolling.set_long_mode(U8G2GL_LONG_CLIP);
    u8g2gl_label plain;
    plain.set_long_mode(U8G2GL_LONG_DOTS);
    plain.set_long_mode(U8G2GL_LONG_CLIP);
    return 0;
}
