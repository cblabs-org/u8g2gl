/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_slider/wd_slider.hpp
 * Purpose: The class of the layout + C++ widget <wd_slider>, which moves a
 *          container of its <view> (design_spec §7.2, "Run-time geometry"):
 *          the class moves only `tray`, and everything inside it, objects and
 *          drawn elements, bound or not, keeps its place inside the tray.
 * Description: Moves the tray right when its view is ready, then down one
 *              pixel on each of its first few ticks, and right by the sum of
 *              the shifts an application commits (§9.2).
 *
 * Exported Classes:
 * - wd_slider: A tray its class moves, with its contents; begin(),
 *   add_shift(), commit() and attach_rows() take the shifts
 */
#ifndef WD_SLIDER_HPP
#define WD_SLIDER_HPP

#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "../../generated/wd_slider_view.hpp"

/**
 * @brief A tray holding a label, a drawn mark and two bound elements, which
 *        its class moves.
 */
class wd_slider : public wd_slider_view {
public:
    /** @brief How far right on_view_ready() moves the tray. */
    static constexpr int16_t kReadyShift = 20;
    /** @brief How many ticks move the tray down, one pixel each. */
    static constexpr uint8_t kTickSteps = 8;

    const u8g2gl_obj* tray_element() const { return tray; }   ///< @brief The `tray` member.
    const u8g2gl_label* tag_element() const { return tag; }   ///< @brief The `tag` member.
    const u8g2gl_label* pip_element() const { return pip; }   ///< @brief The `pip` member.

    /** @brief Moves the tray right by kReadyShift: the first point it may. */
    void on_view_ready() override;

    /**
     * @brief Moves the tray down one pixel, on each of the first kTickSteps
     *        ticks.
     * @return 0 while it has steps left, so the next frame comes at once;
     *         U8G2GL_IDLE after.
     */
    uint32_t tick(uint32_t now_ms) override;

    // --- Data ingestion API (§9.2) ---

    /** @brief Start a batch: the next add_shift() writes the first row. */
    void begin();

    /**
     * @brief Stage one shift in the next row.
     * @param dx Pixels right.
     * @return false when the storage is full, or none is attached.
     */
    bool add_shift(int32_t dx);

    /** @brief Move the tray right by the staged shifts' sum. */
    void commit();

    /**
     * @brief Keep the view over this instance's storage (§9.2).
     * @param data_index The <data>'s declaration index; this widget has one.
     * @param rows       The generated storage.
     */
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

private:
    u8g2gl_rows rows_{};
    size_t staged_ = 0;
    uint8_t steps_ = 0;
};

#endif  // WD_SLIDER_HPP
