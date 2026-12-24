/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_plate/wd_plate.hpp
 * Purpose: The class of the C++ widget <wd_plate>, written by hand over
 *          u8g2gl_label, so it cannot scroll.
 * Description: An empty class.
 *
 * Exported Classes:
 * - wd_plate: A label with a class of its own
 */
#ifndef WD_PLATE_HPP
#define WD_PLATE_HPP

#include "widgets/label/u8g2gl_label.h"

/** @brief A label with a class of its own. */
class wd_plate : public u8g2gl_label {};

#endif  // WD_PLATE_HPP
