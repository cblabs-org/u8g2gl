/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_still/wd_still.hpp
 * Purpose: The class of the layout + C++ widget <wd_still>, which extends the
 *          label. It adds nothing, so what it derives from is the generated
 *          base's choice alone.
 * Description: An empty class over wd_still_view.
 *
 * Exported Classes:
 * - wd_still: A headline that never scrolls
 */
#ifndef WD_STILL_HPP
#define WD_STILL_HPP

#include "../../generated/wd_still_view.hpp"

/** @brief A headline that never scrolls. */
class wd_still : public wd_still_view {};

#endif  // WD_STILL_HPP
