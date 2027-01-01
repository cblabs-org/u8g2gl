/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_trace/wd_trace.cpp
 *
 * Purpose: Draws the series fixture's widget.
 *
 * Description: A reading past either end of the range is drawn at that end.
 *
 * Implements:
 * - wd_trace: set_lowest(), set_highest(), bind_readings(), render()
 */
#include "wd_trace.hpp"

#include <U8g2lib.h>

void wd_trace::set_lowest(int32_t lowest) {
    lowest_ = lowest;
    mark_dirty();
}

void wd_trace::set_highest(int32_t highest) {
    highest_ = highest;
    mark_dirty();
}

bool wd_trace::bind_readings(u8g2gl_series_base* series) {
    series_ = series;
    return series != nullptr && add_value_binding(series->changes(), U8G2GL_SUBJECT_INT, &wd_trace::on_readings);
}

void wd_trace::on_readings(void* binding) {
    if (u8g2gl_obj* self = binding_object(binding)) {
        self->mark_dirty();
    }
}

void wd_trace::render(U8G2& display) {
    if (series_ == nullptr || highest_ <= lowest_) {
        return;
    }
    display.setDrawColor(1);
    for (uint16_t i = 0; i < series_->get_count() && i < get_width(); ++i) {
        int32_t reading = series_->get(i);
        if (reading == U8G2GL_NO_READING) {
            continue;
        }
        reading = reading < lowest_ ? lowest_ : reading > highest_ ? highest_ : reading;
        const int32_t up = (reading - lowest_) * (get_height() - 1) / (highest_ - lowest_);
        display.drawPixel(static_cast<u8g2_uint_t>(get_x() + i),
                          static_cast<u8g2_uint_t>(get_y() + get_height() - 1 - up));
    }
}
