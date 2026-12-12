/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_slider/wd_slider.cpp
 * Purpose: wd_slider's behaviour: it moves its tray and nothing else, so the
 *          frame shows the tray's contents following it, and the canvas's
 *          Layout only (which runs no class) shows them where designed.
 * Description: Reaches the tray through its member, never by a lookup.
 */
#include "wd_slider.hpp"

// wd_slider::on_view_ready
// Init is complete, so the tray may move; its contents move with it.
void wd_slider::on_view_ready() {
    tray->set_x(static_cast<int16_t>(tray->get_x() + kReadyShift));
}

// wd_slider::tick
// One pixel down per tick until the steps are spent.
//   now_ms — unused: the slide counts ticks, so it is the same on every clock
uint32_t wd_slider::tick(uint32_t /*now_ms*/) {
    if (steps_ >= kTickSteps) {
        return U8G2GL_IDLE;
    }
    ++steps_;
    tray->set_y(static_cast<int16_t>(tray->get_y() + 1));
    return 0;
}
