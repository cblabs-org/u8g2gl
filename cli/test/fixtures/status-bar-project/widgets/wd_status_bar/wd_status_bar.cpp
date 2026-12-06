/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_status_bar/wd_status_bar.cpp
 * Purpose: wd_status_bar's behaviour: the icon follows the connection, and
 *          the title takes the icon's place while it is hidden.
 * Description: Reaches its elements through its members, never by a lookup.
 */
#include "wd_status_bar.hpp"

void wd_status_bar::set_connected(bool connected) {
    connected_ = connected;
    // Before on_view_ready() the elements are not configured yet: the state
    // is applied there. After it, the icon follows at once and the title
    // slides from tick().
    if (ready_) wifi->set_hidden(!connected_);
}

void wd_status_bar::on_view_ready() {
    // --- The designed place, then the first state at once, with no slide ---
    title_home_x_ = title->get_x();
    wifi->set_hidden(!connected_);
    title->set_x(title_target_x());
    ready_ = true;
}

uint32_t wd_status_bar::tick(uint32_t now_ms) {
    if (!ready_) return U8G2GL_IDLE;
    const int16_t target = title_target_x();
    const int16_t x = title->get_x();
    if (x == target) return U8G2GL_IDLE;
    // One pixel a step toward the target, at most one step per kSlideStepMs.
    if (now_ms - last_step_ms_ >= kSlideStepMs) {
        title->set_x(static_cast<int16_t>(x < target ? x + 1 : x - 1));
        last_step_ms_ = now_ms;
    }
    return kSlideStepMs;
}

// wd_status_bar::title_target_x
// Online, where it was designed; offline, where the icon is.
int16_t wd_status_bar::title_target_x() const {
    return connected_ ? title_home_x_ : wifi->get_x();
}
