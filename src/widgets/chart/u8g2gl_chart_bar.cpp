/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart_bar.cpp
 *
 * Purpose: Draws a series as bars, such as an equalizer.
 *
 * Description: Where each bar stands, and its height from zero
 *
 * Implements:
 * - u8g2gl_chart_bar_place(): Where one bar stands
 * - draw_bars(): Every bar (file scope)
 * - u8g2gl_chart_bar
 */
#include "draw/u8g2gl_draw.h"
#include "widgets/chart/u8g2gl_chart.h"

int16_t u8g2gl_chart_bar_place(const u8g2gl_chart_area& area, uint16_t index, uint16_t count, uint8_t gap, int16_t& x) {
    // A gap after the last bar too, past the edge, makes every bar alike.
    const int32_t width = static_cast<int32_t>(area.width) + gap;
    const int32_t from = index * width / count;
    const int32_t wide = (index + 1) * width / count - from - gap;
    x = static_cast<int16_t>(area.x + (from < area.width ? from : area.width - 1));
    return static_cast<int16_t>(wide < 1 ? 1 : wide);
}

namespace {

// draw_bars
// The kind u8g2gl_chart_bar. A bar's place counts from the right, so that a
// part-full series grows from there as a line does.
//   display — U8G2 display driver instance, the draw colour set
//   series  — the readings
//   area    — the chart
//   gap     — pixels between two bars
void draw_bars(U8G2& display, const u8g2gl_series_base& series, const u8g2gl_chart_area& area, uint8_t gap) {
    const uint16_t length = series.get_length();
    const uint16_t count = series.get_count();
    const int16_t zero = area.place(0, area.height);
    for (uint16_t i = 0; i < count; ++i) {
        const int32_t reading = series.get(i);
        if (reading == U8G2GL_NO_READING) {
            continue;
        }
        const int16_t end = area.place(reading, area.height);
        const int16_t top = end > zero ? end : zero;
        const int16_t tall = static_cast<int16_t>(end > zero ? end - zero : zero - end);
        int16_t x;
        const int16_t wide = u8g2gl_chart_bar_place(area, static_cast<uint16_t>(length - count + i), length, gap, x);
        if (tall > 0) {
            u8g2gl_draw_square_box(display, x, static_cast<int16_t>(area.y + area.height - top), wide, tall, true);
        }
    }
}

}  // namespace

const u8g2gl_chart_type u8g2gl_chart_bar = {&draw_bars, true};
