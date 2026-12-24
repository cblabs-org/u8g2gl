/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/label_modes.h
 *
 * Purpose: Lets a test run one body over every long_mode. The modes are two
 *          enum types, so that a u8g2gl_label cannot be told to scroll, and a
 *          loop over all four has only their numbers in common.
 *
 * Description: The four modes as numbers, and the setter a number needs.
 *
 * Exported Constants:
 * - kEveryLongMode:   The four U8G2GL_LONG_* values
 *
 * Exported Functions:
 * - set_any_long_mode(): Set a scroll label's mode from its number
 */
#ifndef U8G2GL_TEST_LABEL_MODES_H
#define U8G2GL_TEST_LABEL_MODES_H

#include "widgets/label/u8g2gl_scroll_label.h"

/** Every long_mode, still ones first. */
static constexpr int kEveryLongMode[] = {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS, U8G2GL_LONG_SCROLL,
                                         U8G2GL_LONG_SCROLL_CIRCULAR};

/**
 * @brief Gives a label the mode with this number, through the setter for its kind.
 * @param label The label.
 * @param mode  One of kEveryLongMode.
 */
inline void set_any_long_mode(u8g2gl_scroll_label& label, int mode) {
    if (mode == U8G2GL_LONG_SCROLL || mode == U8G2GL_LONG_SCROLL_CIRCULAR) {
        label.set_long_mode(static_cast<u8g2gl_scroll_mode_t>(mode));
    } else {
        label.set_long_mode(static_cast<u8g2gl_long_mode_t>(mode));
    }
}

#endif // U8G2GL_TEST_LABEL_MODES_H
