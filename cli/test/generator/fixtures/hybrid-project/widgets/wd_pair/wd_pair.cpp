/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_pair/wd_pair.cpp
 * Purpose: wd_pair's behaviour: it records whether its meter was ready first,
 *          and hides its title, so the class's work is visible in the frame
 *          and the canvas's Layout only can be told from the class running.
 * Description: Reaches its elements through its members, never by a lookup.
 */
#include "wd_pair.hpp"

void wd_pair::on_view_ready() {
    inner_ready_first_ = inner != nullptr && inner->is_ready();
    // The designed title is shown in the layout; the class hides it.
    title->set_hidden(true);
}
