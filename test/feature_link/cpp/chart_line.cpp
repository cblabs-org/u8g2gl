/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/chart_line.cpp
 *
 * Purpose: A chart that is a line on a fixed scale, which links no other kind, no automatic
 *          scale and no numbers.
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
    chart.set_type(u8g2gl_chart_line);
    chart.bind_series(&series);
    series.add(5);
    chart.render(display);
}
