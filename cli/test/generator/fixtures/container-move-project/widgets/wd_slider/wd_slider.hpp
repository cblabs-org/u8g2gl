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
 *              pixel on each of its first few ticks.
 *
 * Exported Classes:
 * - wd_slider: A tray its class moves, with its contents
 */
#ifndef WD_SLIDER_HPP
#define WD_SLIDER_HPP

#include "wd_slider_view.hpp"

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

private:
    uint8_t steps_ = 0;
};

#endif  // WD_SLIDER_HPP
