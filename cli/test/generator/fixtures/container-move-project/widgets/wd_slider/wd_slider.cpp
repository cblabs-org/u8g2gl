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
 *              commit() moves it too, from the shifts the application
 *              filled: the facade's call, whichever screen is shown.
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

/** The one field of a shift row: `dx`. */
static constexpr uint8_t kDx = 0;

void wd_slider::begin() {
    staged_ = 0;
}

bool wd_slider::add_shift(int32_t dx) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_int(staged_, kDx, dx);
    ++staged_;
    return true;
}

// wd_slider::commit
// Moves the tray right by the staged shifts' sum; its contents come with it.
void wd_slider::commit() {
    int32_t dx = 0;
    for (size_t row = 0; row < staged_; ++row) {
        dx += rows_.get_int(row, kDx);
    }
    tray->set_x(static_cast<int16_t>(tray->get_x() + dx));
}

// wd_slider::attach_rows
// Keeps the view over this instance's shifts.
//   data_index — the <data>'s index; this widget has one
//   rows       — the generated storage
void wd_slider::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    rows_ = rows;
    staged_ = 0;
}
