/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart_line.cpp
 *
 * Purpose: Draws a series as a line, and as a trace. They are one drawing: each
 *          reading has a column of its own, and a line is the trace turned so
 *          that the newest is at the right.
 *
 *          With more readings than columns, a column is the lowest to the highest
 *          of several, so that no spike is lost. Which ones share it goes by
 *          their place in the series's memory and not by their age. By age,
 *          every new reading would move one from each column to the next, and the
 *          past would flicker.
 *
 * Description: One pass over the readings, oldest first, drawing each column when
 *              the next begins.
 *
 * Implements:
 * - column: One column's readings (file scope)
 * - draw_column(): Draw it, joined to the one before (file scope)
 * - draw_readings(): Every reading, as a line or a trace (file scope)
 * - draw_line(), draw_trace(): The two kinds (file scope)
 * - u8g2gl_chart_line, u8g2gl_chart_trace
 */
#include "core/u8g2gl_coord.h"
#include "draw/u8g2gl_draw.h"
#include "widgets/chart/u8g2gl_chart.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// column
// The readings that share one column, as rows on the display.
struct column {
    int16_t x;       // -1 while there is none
    int16_t top;     // the highest
    int16_t bottom;  // the lowest
    int16_t first;   // the oldest
    int16_t last;    // the newest
};

// draw_column
// One column, and the line to it from the one before, if no gap is between.
//   display — U8G2 display driver instance, the draw colour set
//   area    — the chart
//   before  — the column before, x of -1 for none
//   now     — the column
void draw_column(U8G2& display, const u8g2gl_chart_area& area, const column& before, const column& now) {
    if (now.x < 0) {
        return;
    }
    const int16_t x = static_cast<int16_t>(area.x + now.x);
    display.drawVLine(u8g2gl_coord_pos(x), u8g2gl_coord_pos(now.top), static_cast<u8g2_uint_t>(now.bottom - now.top + 1));
    if (before.x >= 0) {
        u8g2gl_draw_line(display, static_cast<int16_t>(area.x + before.x), before.last, x, now.first);
    }
}

// draw_readings
// Every reading of a series that has some.
//   display — U8G2 display driver instance, the draw colour set
//   series  — the readings
//   area    — the chart
//   turned  — whether the newest is at the right: a line, and not a trace
void draw_readings(U8G2& display, const u8g2gl_series_base& series, const u8g2gl_chart_area& area, bool turned) {
    // --- Step 1: Where the newest reading is ---
    const int32_t length = series.get_length();
    const int32_t count = series.get_count();
    const int32_t start = series.get_start();
    const int32_t width = area.width;
    const bool shared = length > width;  // several readings to a column
    // The column of a place in the series's memory. Few readings reach both
    // edges; many fill whole columns. Under 2^31: 16383 readings by 32767 pixels.
    const auto column_of = [&](int32_t slot) { return shared ? slot * width / length : slot * (width - 1) / (length - 1); };
    int32_t newest = start + count - 1;
    newest = newest >= length ? newest - length : newest;
    const int32_t front = column_of(newest);
    // What a trace leaves empty ahead of the newest reading, so that it shows.
    const int32_t gap = 1 + width / 32;

    // --- Step 2: Each reading, oldest first, gathered into columns ---
    column before{-1, 0, 0, 0, 0};
    column now = before;
    const auto finish = [&](bool joined) {
        draw_column(display, area, before, now);
        before = now;
        before.x = joined ? before.x : static_cast<int16_t>(-1);
        now.x = -1;
    };
    for (int32_t i = 0; i < count; ++i) {
        // --- Step 2a: Its column, or none ---
        int32_t slot = start + i;
        slot = slot >= length ? slot - length : slot;
        const bool lap_before = slot > newest;  // written before the memory last began again
        int32_t x = column_of(slot);
        if (!turned) {
            if (lap_before && x <= front + gap) {
                continue;
            }
        } else if (shared) {
            x += width - 1 - front - (lap_before ? width : 0);
            if (x < 0) {
                continue;  // it shares the newest one's column, a whole turn ago
            }
        } else {
            // By age, so that the points stay evenly spaced across the turn.
            x = width - 1 - (count - 1 - i) * (width - 1) / (length - 1);
        }

        // --- Step 2b: A missing reading ends the line; any other joins its column ---
        const int32_t reading = series.get(static_cast<uint16_t>(i));
        if (reading == U8G2GL_NO_READING) {
            finish(false);
            continue;
        }
        const int16_t y = static_cast<int16_t>(
            area.y + area.height - 1 - area.place(reading, static_cast<int16_t>(area.height - 1)));
        if (now.x != x) {
            if (now.x >= 0) {
                // A trace's newest readings are at its left: no line goes back.
                finish(x > now.x);
            }
            now = {static_cast<int16_t>(x), y, y, y, y};
        } else {
            now.top = y < now.top ? y : now.top;
            now.bottom = y > now.bottom ? y : now.bottom;
            now.last = y;
        }
    }
    draw_column(display, area, before, now);
}

// draw_line
// The kind u8g2gl_chart_line. Its parameters are u8g2gl_chart_type::draw's.
void draw_line(U8G2& display, const u8g2gl_series_base& series, const u8g2gl_chart_area& area, uint8_t) {
    draw_readings(display, series, area, true);
}

// draw_trace
// The kind u8g2gl_chart_trace.
void draw_trace(U8G2& display, const u8g2gl_series_base& series, const u8g2gl_chart_area& area, uint8_t) {
    draw_readings(display, series, area, false);
}

}  // namespace

const u8g2gl_chart_type u8g2gl_chart_line = {&draw_line, false};
const u8g2gl_chart_type u8g2gl_chart_trace = {&draw_trace, false};
