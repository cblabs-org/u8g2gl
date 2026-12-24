/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_pair/wd_pair.hpp
 * Purpose: The class of the layout + C++ widget <wd_pair> (design_spec §6.5),
 *          whose <view> holds another, a <wd_meter>: its generated base gives
 *          it that meter as a member typed as wd_meter, so the pair drives the
 *          meter through the meter's own class.
 * Description: Records whether its meter was ready before it, which is the
 *              order generated init promises (a nested widget first), and
 *              hides its title once its view is ready.
 *
 * Exported Classes:
 * - wd_pair: A meter beside a title
 */
#ifndef WD_PAIR_HPP
#define WD_PAIR_HPP

#include "../../generated/wd_pair_view.hpp"

/**
 * @brief A title over a <wd_meter>, driven from C++.
 */
class wd_pair : public wd_pair_view {
public:
    /** @brief Whether its meter's on_view_ready() had run when its own did. */
    bool inner_ready_first() const { return inner_ready_first_; }

    const u8g2gl_label* title_element() const { return title; }  ///< @brief The `title` member.
    wd_meter* inner_element() const { return inner; }            ///< @brief The nested meter member.

    void on_view_ready() override;

private:
    bool inner_ready_first_ = false;
};

#endif  // WD_PAIR_HPP
