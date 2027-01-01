/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_trace/wd_trace.hpp
 *
 * Purpose: The series fixture's widget: a dot for each reading, so a test can
 *          tell from the frame which readings the widget was given.
 *
 * Description: Column n is reading n. A missing reading has no dot.
 *
 * Exported Classes:
 * - wd_trace: Draws a series
 */
#ifndef WD_TRACE_HPP
#define WD_TRACE_HPP

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"

/** @brief A dot for each reading of a series, the oldest at the left. */
class wd_trace : public u8g2gl_obj {
public:
    /** @brief The reading at the bottom. */
    void set_lowest(int32_t lowest);
    /** @brief The reading at the top. */
    void set_highest(int32_t highest);
    /** @brief Draw @p series, and draw again whenever it changes. */
    bool bind_readings(u8g2gl_series_base* series);
    void render(U8G2& display) override;

private:
    // The series changed: draw a frame.
    static void on_readings(void* binding);

    u8g2gl_series_base* series_ = nullptr;
    int32_t lowest_ = 0;
    int32_t highest_ = 100;
};

#endif // WD_TRACE_HPP
