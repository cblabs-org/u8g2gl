/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_columns/wd_columns.cpp
 * Purpose: wd_columns' behaviour: it keeps the columns init hands it, lays
 *          its labels out from them when its view is ready, and records the
 *          order init reached it in.
 * Description: The columns are kept, never applied as they arrive: init
 *              configures the labels from their own XML after this class's
 *              calls, which would overwrite a position set here. So the
 *              layout waits for on_view_ready(), init's last call.
 */
#include "wd_columns.hpp"

/** One style per alignment, in the enum's order: constants, so they stay in flash. */
static constexpr u8g2gl_style kAligned[] = {
    u8g2gl_style().with_align(U8G2GL_ALIGN_LEFT),
    u8g2gl_style().with_align(U8G2GL_ALIGN_CENTER),
    u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT),
};

void wd_columns::set_gap(int32_t gap) {
    // The view is attached before any setter runs (design_spec §6.5).
    record(cell0 != nullptr ? 'V' : 'v');
    record('S');
    gap_ = static_cast<int16_t>(gap < 0 ? 0 : gap);
}

bool wd_columns::add_column(int32_t width, u8g2gl_align_t align) {
    record('C');
    if (count_ >= kMaxColumns) {
        return false;
    }
    columns_[count_] = {static_cast<int16_t>(width < 0 ? 0 : width), align};
    ++count_;
    return true;
}

// wd_columns::on_view_ready
// Init's last call: the columns are all added and the labels configured, so
// each label takes its column's place; one with no column is hidden.
void wd_columns::on_view_ready() {
    record('Y');
    columns_when_ready_ = count_;

    // --- Step 1: Each label at its column, left to right from the widget's edge ---
    int16_t x = get_x();
    for (size_t i = 0; i < kMaxColumns; ++i) {
        u8g2gl_label* label = cell_at(i);
        if (label == nullptr) {
            continue;
        }
        if (i >= count_) {
            // --- Step 2: A label with no column is not shown ---
            label->set_hidden(true);
            continue;
        }
        label->set_hidden(false);
        label->set_x(x);
        label->set_width(columns_[i].width);
        label->apply_style(kAligned[columns_[i].align]);
        x = static_cast<int16_t>(x + columns_[i].width + gap_);
    }
}

const u8g2gl_label* wd_columns::cell(size_t index) const {
    return cell_at(index);
}

// wd_columns::cell_at
// The view's members by position: cell0, cell1, cell2.
u8g2gl_label* wd_columns::cell_at(size_t index) const {
    switch (index) {
    case 0:
        return cell0;
    case 1:
        return cell1;
    case 2:
        return cell2;
    default:
        return nullptr;
    }
}

// wd_columns::record
// A call after on_view_ready() starts a new init (an application may call
// ui_init() again), so the record always holds the latest init's calls, and
// that init's columns replace the last one's.
void wd_columns::record(char call) {
    if (order_len_ > 0 && order_[order_len_ - 1] == 'Y') {
        order_len_ = 0;
        count_ = 0;
    }
    if (order_len_ + 1u < sizeof(order_)) {
        order_[order_len_++] = call;
        order_[order_len_] = '\0';
    }
}
