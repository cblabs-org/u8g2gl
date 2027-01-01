/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/selector/u8g2gl_selector.h
 *
 * Purpose: A selector: one line that shows one of several options at a time,
 *          between two arrows. Its choosing is u8g2gl_choice's.
 *
 * Description: The u8g2gl_selector class, which adds only its drawing
 *
 * Exported Classes:
 * - u8g2gl_selector: One option between two arrows
 *
 *     Lifecycle (overrides):
 *     - render(): Draw the option and the arrows [u8g2gl_obj]
 */
#ifndef U8G2GL_SELECTOR_H
#define U8G2GL_SELECTOR_H

#include <cstdint>
#include "widgets/choice/u8g2gl_choice.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief One of several options, in the middle of its box, with an arrow at
 *        each side while it has focus.
 *
 * The arrows are hollow while it only has focus and solid while next and
 * previous move through the options. The one that leads nowhere is left out.
 */
class u8g2gl_selector : public u8g2gl_choice {
public:
    /** @brief A selector with no options. */
    u8g2gl_selector();

    /**
     * @brief Draw the option, and the arrows while it has focus.
     *
     * Focused, or styled `invert`, and not disabled, the whole element is
     * filled and its content drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;
};

#endif  // U8G2GL_SELECTOR_H
