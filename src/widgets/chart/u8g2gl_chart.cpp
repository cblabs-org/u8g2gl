/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart.cpp
 *
 * Purpose: Implements what every chart has, whatever its kind: its settings, its
 *          scale, its grid and the order they are drawn in.
 *
 * Description: The place of a value on the scale, and the u8g2gl_chart class
 *
 * Implements:
 * - u8g2gl_chart_area: place()
 * - kMaxDecimals, kGridStep: Its limits (file scope)
 * - draw_grid(): The dotted lines (file scope)
 * - u8g2gl_chart: set_type(), set_range(), set_scale(), set_numbers(),
 *                 set_decimals(), set_grid_lines(), set_bar_gap()
 * - u8g2gl_chart: bind_series(), on_readings_changed()
 * - u8g2gl_chart: draw_chart(), render() [u8g2gl_obj]
 */
#include "widgets/chart/u8g2gl_chart.h"
#include "core/u8g2gl_coord.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// The most digits after the point: a 32-bit number has ten.
constexpr uint8_t kMaxDecimals = 9;

// One dot of a grid line in every so many pixels: clear of the readings, and
// still a line.
constexpr int16_t kGridStep = 4;

// draw_grid
// Dotted lines, evenly spaced between the top and the bottom row.
//   display — U8G2 display driver instance, the draw colour set
//   area    — the chart
//   lines   — how many
void draw_grid(U8G2& display, const u8g2gl_chart_area& area, uint8_t lines) {
    for (uint8_t line = 1; line <= lines; ++line) {
        const int16_t up = static_cast<int16_t>(static_cast<int32_t>(area.height - 1) * line / (lines + 1));
        const u8g2_uint_t y = u8g2gl_coord_pos(area.y + area.height - 1 - up);
        for (int16_t x = 0; x < area.width; x = static_cast<int16_t>(x + kGridStep)) {
            display.drawPixel(u8g2gl_coord_pos(area.x + x), y);
        }
    }
}

}  // namespace

// u8g2gl_chart_area::place
// Halves both distances until the span fits 16 bits, so the product fits 32 and
// no 64-bit division is linked. A halved span is still finer than the pixels it
// is divided into.
//   value  — any value
//   pixels — the distance of the highest value
int16_t u8g2gl_chart_area::place(int32_t value, int16_t pixels) const {
    if (value <= lowest || highest <= lowest) {
        return 0;
    }
    if (value >= highest) {
        return pixels;
    }
    uint32_t span = static_cast<uint32_t>(highest) - static_cast<uint32_t>(lowest);
    uint32_t offset = static_cast<uint32_t>(value) - static_cast<uint32_t>(lowest);
    while (span > 0xFFFFu) {
        span >>= 1;
        offset >>= 1;
    }
    return static_cast<int16_t>((offset * static_cast<uint32_t>(pixels) + span / 2) / span);
}

// u8g2gl_chart
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_chart::u8g2gl_chart() = default;

// u8g2gl_chart::set_type
//   type — the kind, a constant
void u8g2gl_chart::set_type(const u8g2gl_chart_type& type) {
    type_ = &type;
    mark_dirty();
}

// u8g2gl_chart::set_range
// Always marks the frame dirty: the designer changes a range in place.
//   range — the constant to use
void u8g2gl_chart::set_range(const u8g2gl_range& range) {
    range_ = &range;
    mark_dirty();
}

// u8g2gl_chart::set_scale
//   scale — what finds the scale, or nullptr for the range
void u8g2gl_chart::set_scale(u8g2gl_chart_scale_t scale) {
    scale_ = scale;
    mark_dirty();
}

void u8g2gl_chart::set_numbers(u8g2gl_chart_numbers_t numbers) {
    numbers_ = numbers;
    mark_dirty();
}

// u8g2gl_chart::set_decimals
//   decimals — digits after the point; more than 9 is 9
void u8g2gl_chart::set_decimals(uint8_t decimals) {
    decimals_ = decimals > kMaxDecimals ? kMaxDecimals : decimals;
    mark_dirty();
}

// u8g2gl_chart::set_grid_lines
//   lines — how many
void u8g2gl_chart::set_grid_lines(uint8_t lines) {
    grid_lines_ = lines;
    mark_dirty();
}

// u8g2gl_chart::set_bar_gap
//   pixels — between two bars
void u8g2gl_chart::set_bar_gap(uint8_t pixels) {
    bar_gap_ = pixels;
    mark_dirty();
}

// u8g2gl_chart::bind_series
// The series is kept first, because registering calls the observer at once.
//   series — the series to draw; must outlive this chart
bool u8g2gl_chart::bind_series(u8g2gl_series_base* series) {
    if (series == nullptr) {
        return false;
    }
    const u8g2gl_series_base* const before = series_;
    series_ = series;
    if (!add_value_binding(series->changes(), U8G2GL_SUBJECT_INT, &u8g2gl_chart::on_readings_changed)) {
        series_ = before;
        return false;
    }
    return true;
}

// u8g2gl_chart::on_readings_changed
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_chart::on_readings_changed(void* binding) {
    if (u8g2gl_obj* const chart = binding_object(binding)) {
        chart->mark_dirty();
    }
}

// u8g2gl_chart::draw_chart
//   display — U8G2 display driver instance
u8g2gl_chart_area u8g2gl_chart::draw_chart(U8G2& display) const {
    // --- Step 1: The space it has ---
    const u8g2gl_style style = get_resolved_style();
    u8g2gl_chart_area area{static_cast<int16_t>(x_ + style.padding),
                           static_cast<int16_t>(y_ + style.padding),
                           static_cast<int16_t>(w_ - 2 * style.padding),
                           static_cast<int16_t>(h_ - 2 * style.padding),
                           range_->min_value,
                           range_->max_value};
    display.setDrawColor(begin_inverted_box(display, style));
    if (area.width <= 0 || area.height <= 0) {
        area.height = 0;
        return area;
    }

    // --- Step 2: The scale, and its numbers, which make the chart narrower ---
    const bool readings = series_ != nullptr && type_ != nullptr && series_->get_count() > 0;
    if (scale_ != nullptr && readings) {
        scale_(*series_, range_->step, type_->from_zero, area.lowest, area.highest);
    }
    if (numbers_ != nullptr) {
        numbers_(display, style, decimals_, area);
        if (area.width <= 0) {
            area.height = 0;
            return area;
        }
    }

    // --- Step 3: The grid, then the readings over it ---
    draw_grid(display, area, grid_lines_);
    if (readings) {
        type_->draw(display, *series_, area, bar_gap_);
    }
    return area;
}

// u8g2gl_chart::render
//   display — U8G2 display driver instance
void u8g2gl_chart::render(U8G2& display) {
    draw_chart(display);
}
