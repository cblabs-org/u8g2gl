/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/chart_all.cpp
 *
 * Purpose: Every part of a chart but the peak marks, whose class is a program of its own.
 *
 * Description: A use_feature() for the link guard (expected_features.txt).
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)screen;
    static u8g2gl_series_n<int16_t, 8, 1> series;
    static u8g2gl_chart chart;
    chart.set_coords(0, 0, 64, 32);
    chart.set_type(u8g2gl_chart_bar);
    chart.set_type(u8g2gl_chart_line);
    chart.set_scale(u8g2gl_chart_scale_auto);
    chart.set_show_range(true);
    chart.bind_series(&series);
    series.add(5);
    chart.render(display);
}
