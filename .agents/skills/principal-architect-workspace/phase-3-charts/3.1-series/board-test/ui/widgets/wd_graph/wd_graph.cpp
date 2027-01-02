/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.1-series/board-test/ui/widgets/wd_graph/wd_graph.cpp
 *
 * Purpose: Draws the graph.
 *
 * Description: The graph of docs/reference/customising-with-cpp.md, unchanged.
 *
 * Implements:
 * - wd_graph: set_highest(), bind_readings(), on_readings(), render()
 */
#include <U8g2lib.h>
#include "wd_graph.hpp"

void wd_graph::set_highest(int32_t highest) {
    highest_ = highest;
    mark_dirty();
}

bool wd_graph::bind_readings(u8g2gl_series_base* readings) {
    readings_ = readings;
    return add_value_binding(readings->changes(), U8G2GL_SUBJECT_INT, &wd_graph::on_readings);
}

void wd_graph::on_readings(void* binding) {
    if (u8g2gl_obj* graph = binding_object(binding)) {
        graph->mark_dirty();  // a reading arrived: draw again
    }
}

void wd_graph::render(U8G2& display) {
    if (readings_ == nullptr) return;
    display.setDrawColor(1);
    const int32_t count = readings_->get_count();
    const int32_t shown = count < get_width() ? count : get_width();
    const int32_t left = get_x() + get_width() - shown;  // the newest is at the right
    int32_t last_y = -1;                                 // no reading yet to draw from
    for (int32_t i = 0; i < shown; ++i) {
        int32_t reading = readings_->get(count - shown + i);
        if (reading == U8G2GL_NO_READING) {
            last_y = -1;  // a gap
            continue;
        }
        if (reading < 0) reading = 0;
        if (reading > highest_) reading = highest_;
        const int32_t y = get_y() + get_height() - 1 - reading * (get_height() - 1) / highest_;
        if (last_y < 0) {
            display.drawPixel(left + i, y);
        } else {
            display.drawLine(left + i - 1, last_y, left + i, y);
        }
        last_y = y;
    }
}
