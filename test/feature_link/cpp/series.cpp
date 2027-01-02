/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/cpp/series.cpp
 *
 * Purpose: A series of readings, added to, replaced and read, which is what the
 *          report calls series.
 *
 * Description: A use_feature() for the link guard (expected_features.txt).
 */
#include <U8g2lib.h>
#include "u8g2gl.h"

#include "../use_feature.h"

void use_feature(U8G2& display, u8g2gl_screen& screen) {
    (void)display;
    (void)screen;
    static u8g2gl_series_n<int16_t, 8, 1> series;
    const int16_t readings[] = {1, 2, 3};
    series.set(readings, 3);
    series.add(series.get(0));
}
