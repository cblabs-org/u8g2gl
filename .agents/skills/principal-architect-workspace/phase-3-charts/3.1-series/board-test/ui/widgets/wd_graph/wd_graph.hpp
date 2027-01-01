/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: phase-3-charts/3.1-series/board-test/ui/widgets/wd_graph/wd_graph.hpp
 *
 * Purpose: A line through the newest readings of a series.
 *
 * Description: The graph of docs/reference/customising-with-cpp.md, unchanged.
 *
 * Exported Classes:
 * - wd_graph: Draws a series
 */
#ifndef WD_GRAPH_HPP
#define WD_GRAPH_HPP

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"

class wd_graph : public u8g2gl_obj {
public:
    void set_highest(int32_t highest);
    bool bind_readings(u8g2gl_series_base* readings);
    void render(U8G2& display) override;

private:
    static void on_readings(void* binding);

    u8g2gl_series_base* readings_ = nullptr;
    int32_t highest_ = 100;
};

#endif
