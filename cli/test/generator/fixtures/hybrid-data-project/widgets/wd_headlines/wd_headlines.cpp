/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_headlines/wd_headlines.cpp
 * Purpose: wd_headlines' behaviour: it keeps its headlines in the storage the
 *          generator attaches, shows one in its label, and records the order
 *          init reached it in.
 * Description: The label points at a row of the storage. Rows are rewritten
 *              in place, so the pointer may not change when the text does,
 *              and set_text() with the same pointer is a no-op: show() calls
 *              refresh_text() after it, which re-measures the label.
 */
#include "wd_headlines.hpp"

/** The one field of a headline row: `text`. */
static constexpr uint8_t kText = 0;

void wd_headlines::set_start_index(int32_t start_index) {
    // The view is attached before any setter runs (design_spec §6.5).
    record(line != nullptr ? 'V' : 'v');
    record('S');
    start_index_ = start_index < 0 ? 0 : start_index;
}

void wd_headlines::begin() {
    staged_ = 0;
}

bool wd_headlines::add_headline(const char* text) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_string(staged_, kText, text != nullptr ? text : "");
    ++staged_;
    return true;
}

void wd_headlines::commit() {
    count_ = staged_;
    show();
}

const char* wd_headlines::headline(size_t index) const {
    return index < count_ ? rows_.get_string(index, kText) : nullptr;
}

// wd_headlines::attach_rows
// Keeps the view over this instance's headlines. A new view starts empty:
// headlines written to an earlier one are not this storage's.
void wd_headlines::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    record('R');
    rows_ = rows;
    staged_ = 0;
    count_ = 0;
}

// wd_headlines::on_view_ready
// Init's last call: the rows are attached by now, so the class may use them.
void wd_headlines::on_view_ready() {
    record('Y');
    capacity_when_ready_ = rows_.capacity();
    show();
}

// wd_headlines::record
// A call after on_view_ready() starts a new init (an application may call
// ui_init() again), so the record always holds the latest init's calls.
void wd_headlines::record(char call) {
    if (order_len_ > 0 && order_[order_len_ - 1] == 'Y') {
        order_len_ = 0;
    }
    if (order_len_ + 1u < sizeof(order_)) {
        order_[order_len_++] = call;
        order_[order_len_] = '\0';
    }
}

// wd_headlines::show
// Before on_view_ready() the label is not yet configured, so nothing is shown.
void wd_headlines::show() {
    if (line == nullptr) {
        return;
    }
    const char* text = count_ == 0 ? "" : rows_.get_string(static_cast<size_t>(start_index_) % count_, kText);
    line->set_text(text);
    line->refresh_text();  // the same row may hold new text
}
