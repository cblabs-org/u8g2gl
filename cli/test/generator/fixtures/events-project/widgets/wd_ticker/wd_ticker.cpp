/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_ticker/wd_ticker.cpp
 * Purpose: wd_ticker's behaviour: it reacts to its message's cycles, so the
 *          frame shows the class hearing a child event, and the canvas's
 *          Layout only (which never shows the marker) can be told from it.
 * Description: Reaches its elements through its members, never by a lookup.
 */
#include "wd_ticker.hpp"

// wd_ticker::on_child_event
// Takes the message's cycles and passes everything else on.
//   source — the element the event happened to
//   event  — what happened
bool wd_ticker::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    if (event != U8G2GL_TRIGGER_SCROLL_CYCLE || source != message) {
        return false;
    }
    if (cycles_ < UINT16_MAX) {
        ++cycles_;
    }
    marker->set_hidden(false);
    return true;
}
