/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_peak_chart.h
 *
 * Purpose: The chart whose bars have peak marks: u8g2gl_chart, plus a line above
 *          each bar that stays at its highest recent level and falls slowly. A
 *          class of its own, so that only a design with marks links their timing
 *          and carries their memory.
 *
 *          The element is still `<u8g2gl_chart>`: the chart's manifest names
 *          this class for one that writes `peaks`, and the generator constructs
 *          it. Hand-written code that wants marks declares one.
 *
 * Description: Declaration of u8g2gl_peak_chart
 *
 * Exported Classes:
 * - u8g2gl_peak_chart: A chart with peak marks, inheriting from u8g2gl_chart.
 *     - set_peaks():              Show the marks or not
 *     - set_peak_fall_px_per_sec(): How fast they fall
 *     - attach_buffer():          Receive their memory [u8g2gl_obj]
 *     - tick():                   Let them fall [u8g2gl_obj]
 *     - render():                 Draw the chart, then the marks [u8g2gl_obj]
 */
#ifndef U8G2GL_PEAK_CHART_H
#define U8G2GL_PEAK_CHART_H

#include <cstddef>
#include <cstdint>

#include "widgets/chart/u8g2gl_chart.h"

/**
 * @brief A u8g2gl_chart whose bars have peak marks.
 *
 * A mark jumps up with its bar and then falls until it lands on it. Nothing is
 * redrawn once every mark has landed. A line or a trace has none.
 */
class u8g2gl_peak_chart : public u8g2gl_chart {
public:
    /** @brief A chart with no marks until attach_buffer() gives it memory. */
    u8g2gl_peak_chart();

    /**
     * @brief Show the marks, or not.
     * @param show Whether to. They show from the start.
     */
    void set_peaks(bool show);

    /**
     * @brief Set how fast the marks fall.
     * @param speed In pixels a second; 0 is taken as 1.
     */
    void set_peak_fall_px_per_sec(uint8_t speed);

    /**
     * @brief Receive the marks' memory: a byte for each place in the series.
     * @param buffer_index 0: the chart has one `<buffer>`.
     * @param bytes        The memory. It must outlive this chart.
     * @param size         How many bytes. Bars past the last have no mark.
     */
    void attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) override;

    /**
     * @brief Let the marks fall.
     * @param now_ms Current timestamp in milliseconds.
     * @return When they next move, or U8G2GL_IDLE once all have landed.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the chart, then the marks above its bars.
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    uint8_t speed_ = 20;           ///< Pixels a second
    uint8_t* levels_ = nullptr;    ///< Each mark's height in pixels; not owned
    uint16_t last_ms_ = 0;         ///< When they last fell, the low 16 bits
    uint16_t size_ : 14;           ///< How many bytes levels_ has
    uint16_t falling_ : 1;         ///< Whether a mark is above its bar
    uint16_t hidden_ : 1;          ///< set_peaks(false)
};

#endif // U8G2GL_PEAK_CHART_H
