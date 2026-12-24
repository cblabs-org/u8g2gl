/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_status_bar/wd_status_bar.hpp
 * Purpose: wd_status_bar's class: what the status bar does at run time with
 *          the layout in wd_status_bar.xml. Offline, it hides the Wi-Fi icon
 *          and slides the title into the icon's place; online again, it shows
 *          the icon and slides the title back.
 * Description: Derives from the generated wd_status_bar_view, whose members
 *              `wifi`, `title` and `time_of_day` point at the <view>'s
 *              elements. They are null while the constructor runs, and the
 *              elements are configured only by on_view_ready(), so the
 *              designed title position is read there. The first state is
 *              applied at once; a later change slides the title a pixel a
 *              step from tick().
 */
#ifndef WD_STATUS_BAR_HPP
#define WD_STATUS_BAR_HPP

#include "../../generated/wd_status_bar_view.hpp"

class wd_status_bar : public wd_status_bar_view {
public:
    /**
     * @brief Whether the device is online: the setter of the `connected` prop.
     *        Offline hides the icon and moves the title to where the icon is;
     *        online restores both. Init calls it with the designed value
     *        before on_view_ready(); the application calls it when that
     *        changes.
     * @param connected The state.
     */
    void set_connected(bool connected);

    /** @brief The state last set. */
    bool is_connected() const { return connected_; }

    void on_view_ready() override;
    uint32_t tick(uint32_t now_ms) override;

private:
    // title_target_x
    // Where the title belongs in the current state, in screen pixels.
    int16_t title_target_x() const;

    /** Milliseconds between one-pixel steps of the slide. */
    static constexpr uint32_t kSlideStepMs = 40;

    bool connected_ = true;  // The prop's default, which init does not restate.
    bool ready_ = false;
    int16_t title_home_x_ = 0;
    uint32_t last_step_ms_ = 0;
};

#endif  // WD_STATUS_BAR_HPP
