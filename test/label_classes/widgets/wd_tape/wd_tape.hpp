/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_tape/wd_tape.hpp
 * Purpose: The class of the C++ widget <wd_tape>, written by hand over
 *          u8g2gl_scroll_label, so it can scroll.
 * Description: An empty class.
 *
 * Exported Classes:
 * - wd_tape: A label with a class of its own
 */
#ifndef WD_TAPE_HPP
#define WD_TAPE_HPP

#include "widgets/label/u8g2gl_scroll_label.h"

/** @brief A label with a class of its own. */
class wd_tape : public u8g2gl_scroll_label {};

#endif  // WD_TAPE_HPP
