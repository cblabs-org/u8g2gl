/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/compatibility/widgets/wd_panel/wd_panel.hpp
 *
 * Purpose: A layout with a class, as a user writes one: the class derives from
 *          the generated view class and reaches its elements by name.
 *
 * Description: Counts the cycles of its scrolling message, from the start count
 *              the design gives it.
 *
 * Exported Classes:
 * - wd_panel: set_start(), cycles(), ready(), message_width(),
 *             on_child_event(), on_view_ready()
 */
#ifndef WD_PANEL_HPP
#define WD_PANEL_HPP

#include "../../generated/wd_panel_view.hpp"

/** @brief A message whose cycles this class counts. */
class wd_panel : public wd_panel_view {
public:
    void set_start(int32_t start) { cycles_ = start; }              ///< @brief The `start` prop's setter.
    int32_t cycles() const { return cycles_; }                      ///< @brief The start count and every cycle since.
    bool ready() const { return ready_; }                           ///< @brief Whether on_view_ready() has run.
    int16_t message_width() const { return message->get_width(); }  ///< @brief Of an element in its view.

    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;
    void on_view_ready() override { ready_ = true; }

private:
    int32_t cycles_ = 0;
    bool ready_ = false;
};

#endif  // WD_PANEL_HPP
