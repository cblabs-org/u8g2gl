/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_meter/wd_meter.cpp
 * Purpose: wd_meter's behaviour: what it records at construction and when its
 *          view is ready, including the limit its setter was given, and how
 *          it moves, resizes and hides its elements, and what its bound
 *          `online` prop does.
 * Description: Every change goes through the elements' own setters, which mark
 *              the frame dirty, so the class never needs to.
 */
#include "wd_meter.hpp"

#include <cstring>

wd_meter::wd_meter() {
    // The generated base sets the members after construction; reading them
    // here is the one place it is allowed, and only to prove they are null.
    members_null_at_construction_ = caption == nullptr && panel == nullptr && value == nullptr;
}

void wd_meter::on_view_ready() {
    // Every element is built and configured by now: `value` carries its
    // designed text, which init set after handing the members over.
    members_set_when_ready_ = caption != nullptr && panel != nullptr && value != nullptr &&
                              value->get_text() != nullptr && std::strcmp(value->get_text(), "0") == 0;
    // Init calls the prop setters before this hook, so a written limit is here.
    limit_when_ready_ = limit_;
    ready_ = true;
}

// wd_meter::set_online
// The setter bind_online() calls: hides the value while the meter is offline.
// Bindings register after every element is configured, so `value` is set
// whenever a binding calls this; a direct call before attach is tolerated.
void wd_meter::set_online(bool online) {
    online_ = online;
    ++online_calls_;
    if (value != nullptr) {
        value->set_hidden(!online);
    }
}

void wd_meter::show_value(bool shown) {
    value->set_hidden(!shown);
}

void wd_meter::slide_caption(int16_t dx) {
    caption->set_x(static_cast<int16_t>(get_x() + dx));
}

// on_size_changed
// Keeps the caption and the panel as wide as the meter. Init resizes the
// meter before it configures its elements, so this also runs then, while the
// members are set but not yet configured; init then sets each element's
// designed geometry, which is the same.
void wd_meter::on_size_changed() {
    if (caption == nullptr || panel == nullptr) return;
    caption->set_width(get_width());
    panel->set_width(get_width());
}
