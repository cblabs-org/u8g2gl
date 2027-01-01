/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/page_dots/u8g2gl_page_dots.h
 *
 * Purpose: A row of dots, one for each page, with the current one filled. An
 *          indicator only: it takes no input.
 *
 * Description: The u8g2gl_page_dots class, and the drawing it shares with the
 *              icon menu
 *
 * Exported Functions:
 * - u8g2gl_draw_page_dots(): Draw a row of dots, centred in a box
 *
 * Exported Classes:
 * - u8g2gl_page_dots: The element
 *
 *     Content:
 *     - set_count(), get_count(): How many pages there are
 *     - set_value(), get_value(): Which is the current one, from 0
 *     - bind_value():             Follow an int subject
 *
 *     Lifecycle (overrides):
 *     - tick(), render() [u8g2gl_obj]
 */
#ifndef U8G2GL_PAGE_DOTS_H
#define U8G2GL_PAGE_DOTS_H

#include <cstdint>
#include "core/u8g2gl_obj.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Draw a row of dots, one filled, in the middle of a box.
 *
 * A dot is as tall as the box, or smaller when they would not all fit its
 * width, down to three pixels. When even those do not fit, it shows as many as
 * do, the current one among them. No pixel is drawn twice.
 *
 * @param display U8G2 display context, its draw colour set.
 * @param box     Where they go. Less than three pixels either way draws nothing.
 * @param count   How many dots.
 * @param value   Which is filled, from 0. Outside them, none is.
 */
void u8g2gl_draw_page_dots(U8G2& display, const u8g2gl_rect& box, uint16_t count, int32_t value);

/**
 * @brief A row of dots that shows which of several pages is open.
 *
 * Starts with no dots, at page 0.
 */
class u8g2gl_page_dots : public u8g2gl_obj {
public:
    /** @brief A row with no dots yet. */
    u8g2gl_page_dots();

    /**
     * @brief Set how many pages there are.
     * @param count One dot for each.
     */
    void set_count(uint16_t count);

    /** @brief How many pages there are. */
    uint16_t get_count() const { return count_; }

    /**
     * @brief Set the current page. Marks the frame dirty on a change.
     * @param value Its position, from 0. Outside the pages, no dot is filled. One
     *              that does not fit in 16 bits is kept as -1.
     */
    void set_value(int32_t value);

    /** @brief The current page, as it was set. */
    int32_t get_value() const { return value_; }

    /**
     * @brief Follow an int subject's value.
     * @param subject Int subject, or an enum one, which holds its value's
     *                position. Must outlive this object.
     * @return false if it could not be bound (u8g2gl_obj::add_value_binding()).
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    /** @brief Never animates. @return U8G2GL_IDLE. */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the dots, `padding` pixels inside the box.
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    /**
     * @brief Observer callback for bind_value().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    int16_t value_ = 0;   ///< As it was set, or -1; it may be outside the pages
    uint16_t count_ = 0;  ///< How many pages
};

#endif  // U8G2GL_PAGE_DOTS_H
