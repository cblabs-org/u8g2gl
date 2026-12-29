/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/compatibility/widgets/wd_panel/wd_panel.cpp
 *
 * Purpose: The part of wd_panel that is not in its header.
 *
 * Description: One child event taken, the rest passed on.
 *
 * Implements:
 * - wd_panel: on_child_event()
 */
#include "wd_panel.hpp"

// wd_panel::on_child_event
// Takes the message's cycles. Every other event travels on.
bool wd_panel::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    // A default, as compatibility.md asks: a later version may add triggers.
    switch (event) {
        case U8G2GL_TRIGGER_SCROLL_CYCLE:
            if (source == message) {
                ++cycles_;
                return true;
            }
            return false;
        default:
            return false;
    }
}
