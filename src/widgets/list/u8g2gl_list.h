/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/list/u8g2gl_list.h
 *
 * Purpose: A list: options in rows, one of them the current one, that scrolls
 *          when there are more than fit. Its choosing is u8g2gl_choice's.
 *
 * Description: The u8g2gl_list class, which adds its drawing and the row at its
 *              top. A list the sketch fills is u8g2gl_row_list, derived from it,
 *              so that a list with written options links none of that code.
 *
 * Exported Classes:
 * - u8g2gl_list: Rows that scroll, with one highlighted
 *
 *     Lifecycle (overrides):
 *     - render(): Draw the rows in view and the scroll bar [u8g2gl_obj]
 */
#ifndef U8G2GL_LIST_H
#define U8G2GL_LIST_H

#include <cstdint>
#include "widgets/choice/u8g2gl_choice.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Options in rows, one of them the current one.
 *
 * A row is as tall as the font and two pixels more, and the list shows as many
 * whole rows as fit. It scrolls by whole rows, only as far as brings the
 * current one into view, and shows a thin bar at its right when there are more.
 * A row too long for the list is cut off.
 */
class u8g2gl_list : public u8g2gl_choice {
public:
    /** @brief A list with no options. */
    u8g2gl_list();

    /**
     * @brief Draw the rows in view and the scroll bar.
     *
     * The current row has a frame round it, or is filled while next and
     * previous move through the list. Only while the list has focus and they do
     * not is the whole of it inverted (§12.2): a list alone on its screen, where
     * they always do, looks like a menu.
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    uint16_t top_ = 0;  ///< The first row in view, settled at each render
};

#endif  // U8G2GL_LIST_H
