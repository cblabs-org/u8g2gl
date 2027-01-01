/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_peak_chart.cpp
 *
 * Purpose: Implements the marks above a chart's bars.
 *
 * Description: Drawing raises each mark to its bar and sees whether any is still
 *              above one; tick() lowers them all. So tick() never needs the
 *              scale, and a mark's height is found in one place.
 *
 * Implements:
 * - u8g2gl_peak_chart: set_peaks(), set_peak_fall_px_per_sec()
 * - u8g2gl_peak_chart: attach_buffer(), tick(), render() [u8g2gl_obj]
 */
#include "widgets/chart/u8g2gl_peak_chart.h"
#include "draw/u8g2gl_draw.h"

// u8g2gl_peak_chart
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_peak_chart::u8g2gl_peak_chart() : size_(0), falling_(0), hidden_(0) {}

// u8g2gl_peak_chart::set_peaks
//   show — whether the marks are drawn
void u8g2gl_peak_chart::set_peaks(bool show) {
    hidden_ = show ? 0 : 1;
    mark_dirty();
}

// u8g2gl_peak_chart::set_peak_fall_px_per_sec
//   speed — pixels a second; 0 is 1, for a mark has to land
void u8g2gl_peak_chart::set_peak_fall_px_per_sec(uint8_t speed) {
    speed_ = speed == 0 ? 1 : speed;
}

// u8g2gl_peak_chart::attach_buffer
// Every mark starts on the floor, and the next drawing raises it.
//   bytes — the memory
//   size  — how many
void u8g2gl_peak_chart::attach_buffer(uint8_t, uint8_t* bytes, size_t size) {
    levels_ = bytes;
    size_ = static_cast<uint16_t>(size < U8G2GL_SERIES_MAX_LENGTH ? size : U8G2GL_SERIES_MAX_LENGTH) & 0x3FFFu;
    for (uint16_t i = 0; i < size_; ++i) {
        levels_[i] = 0;
    }
    mark_dirty();
}

// u8g2gl_peak_chart::tick
//   now_ms — current system millisecond timestamp
uint32_t u8g2gl_peak_chart::tick(uint32_t now_ms) {
    // --- Step 1: Nothing falls: keep the time, for when something does ---
    const uint16_t now = static_cast<uint16_t>(now_ms);
    if (falling_ == 0) {
        last_ms_ = now;
        return U8G2GL_IDLE;
    }

    // --- Step 2: How many whole pixels the time since allows ---
    const uint32_t elapsed = static_cast<uint16_t>(now - last_ms_);
    const uint32_t pixels = elapsed * speed_ / 1000;
    if (pixels > 0) {
        last_ms_ = static_cast<uint16_t>(last_ms_ + pixels * 1000 / speed_);
        // --- Step 3: Lower them all; drawing raises those that went too far ---
        // None is left up when the chart is hidden and so never drawn.
        falling_ = 0;
        for (uint16_t i = 0; i < size_; ++i) {
            levels_[i] = levels_[i] > pixels ? static_cast<uint8_t>(levels_[i] - pixels) : static_cast<uint8_t>(0);
            falling_ = levels_[i] > 0 ? 1 : falling_;
        }
        mark_dirty();
    }
    return falling_ != 0 ? 1000 / speed_ + 1 : U8G2GL_IDLE;
}

// u8g2gl_peak_chart::render
//   display — U8G2 display driver instance
void u8g2gl_peak_chart::render(U8G2& display) {
    // --- Step 1: The chart. Marks are for bars, which stand on zero ---
    const u8g2gl_chart_area area = draw_chart(display);
    falling_ = 0;
    const u8g2gl_series_base* const series = get_series();
    if (area.height <= 0 || series == nullptr || get_type() == nullptr || !get_type()->from_zero || hidden_ != 0) {
        return;
    }

    // --- Step 2: Each mark, at its bar's top or higher ---
    const uint16_t length = series->get_length();
    const uint16_t empty = static_cast<uint16_t>(length - series->get_count());
    for (uint16_t i = 0; i < size_ && i < length; ++i) {
        // A missing reading has no bar, so its mark falls to the floor.
        const int32_t reading = i < empty ? U8G2GL_NO_READING : series->get(static_cast<uint16_t>(i - empty));
        const int16_t place = reading == U8G2GL_NO_READING ? 0 : area.place(reading, area.height);
        const uint8_t top = static_cast<uint8_t>(place > UINT8_MAX ? UINT8_MAX : place);
        if (levels_[i] <= top) {
            levels_[i] = top;
            continue;  // it is the bar's own top row
        }
        falling_ = 1;
        int16_t x;
        const int16_t wide = u8g2gl_chart_bar_place(area, i, length, get_bar_gap(), x);
        u8g2gl_draw_hline(display, x, static_cast<int16_t>(area.y + area.height - levels_[i]), wide);
    }
}
