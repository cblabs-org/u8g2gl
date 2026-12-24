/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_ticker/wd_ticker.hpp
 * Purpose: The class of the layout + C++ widget <wd_ticker>, which hears a
 *          child event (design_spec "Child events for C++ extensions"): each
 *          SCROLL_CYCLE of its nested `message` label, reached through the
 *          one hook every element has, with no attribute and no polling.
 * Description: Counts the cycles and shows its marker on the first.
 *
 * Exported Classes:
 * - wd_ticker: A message whose cycles its class counts
 */
#ifndef WD_TICKER_HPP
#define WD_TICKER_HPP

#include "../../generated/wd_ticker_view.hpp"

/**
 * @brief A message in a frame, and a marker its class shows once the message
 *        has completed a cycle.
 */
class wd_ticker : public wd_ticker_view {
public:
    /** @brief Cycles of `message` heard so far. */
    uint16_t cycles() const { return cycles_; }

    const u8g2gl_label* marker_element() const { return marker; }  ///< @brief The `marker` member.

    /**
     * @brief Handles `message`'s SCROLL_CYCLE: counts it and shows the marker.
     * @return true for that event, so it travels no further; false otherwise.
     */
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;

private:
    uint16_t cycles_ = 0;
};

#endif  // WD_TICKER_HPP
