/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/spinner/u8g2gl_spinner.h
 *
 * Purpose: Shows that something is happening when there is no percentage to
 *          show: dots that chase each other round a ring, or an arc with a gap
 *          that turns. Allocates nothing ([D-1]).
 *
 *          It costs nothing while it cannot be seen. Every element is ticked,
 *          hidden or not, but only one that can be seen is drawn, so the
 *          spinner stops when a step it took was not drawn, and starts again
 *          when it is. That covers a hidden container, which an element cannot
 *          see for itself.
 *
 *          Each kind is reached through a pointer that only the setter's
 *          argument names, as a chart's is, so firmware holds the kinds it uses.
 *
 * Description: The two kinds, and the u8g2gl_spinner class
 *
 * Exported Types:
 * - u8g2gl_spinner_type: One kind of spinner
 *
 * Exported Constants:
 * - U8G2GL_SPINNER_STEPS: How many steps make a turn
 * - u8g2gl_spinner_dots, u8g2gl_spinner_arc: The two kinds
 *
 * Exported Classes:
 * - u8g2gl_spinner: Something that turns while the sketch is busy
 *     - set_type():                                       Dots or an arc
 *     - set_turn_duration_ms(), get_turn_duration_ms():   How long a turn takes
 *     - tick(), render() [u8g2gl_obj]
 */
#ifndef U8G2GL_SPINNER_H
#define U8G2GL_SPINNER_H

#include <cstdint>

#include "core/u8g2gl_obj.h"

// Forward declaration of U8G2 display class
class U8G2;

/** How many steps make a turn. Each redraws the display once. */
constexpr uint8_t U8G2GL_SPINNER_STEPS = 8;

/**
 * @brief One kind of spinner: a constant in flash.
 *
 * Name one of the two below. Naming it is what links its drawing.
 */
struct u8g2gl_spinner_type {
    /** Draws a step, 0 to 7 clockwise from the top, in a square of `size` and in the colour already set. */
    void (*draw)(U8G2& display, int16_t x, int16_t y, int16_t size, uint8_t step);
};

/** Eight dots in a ring. The largest leads, and those behind it shrink. */
extern const u8g2gl_spinner_type u8g2gl_spinner_dots;

/** Three quarters of a ring. Its gap leads. */
extern const u8g2gl_spinner_type u8g2gl_spinner_arc;

/**
 * @brief Something that turns while the sketch is busy.
 *
 * Starts at one turn a second, and with no kind: until set_type() it draws
 * nothing. Show and hide it as any element, with set_hidden() or a condition.
 *
 * It turns only while ui_handler() is called. During a job that blocks the
 * loop it stands still, unless the job calls ui_handler() between its parts.
 */
class u8g2gl_spinner : public u8g2gl_obj {
public:
    /** @brief A spinner of no kind yet, at one turn a second (§13.7). */
    u8g2gl_spinner();

    /**
     * @brief Set how it is drawn. Marks the frame dirty.
     * @param type u8g2gl_spinner_dots or u8g2gl_spinner_arc.
     */
    void set_type(const u8g2gl_spinner_type& type);

    /** @brief Refused: a temporary kind would be gone before it was drawn. */
    void set_type(const u8g2gl_spinner_type&& type) = delete;

    /**
     * @brief Set how long one turn takes. Marks the frame dirty.
     * @param ms Milliseconds for the eight steps of a turn. Each step sends the
     *           whole display. Below 8, it stands still.
     */
    void set_turn_duration_ms(uint16_t ms);

    /** @brief How long one turn takes, in milliseconds. */
    uint16_t get_turn_duration_ms() const { return turn_duration_ms_; }

    /**
     * @brief Take the step that is due by the clock, so a slow loop skips steps
     *        and does not turn slower.
     * @param now_ms Current time in milliseconds.
     * @return Milliseconds to the next step, or U8G2GL_IDLE while the spinner
     *         cannot be seen.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the step, in the largest square that fits `padding` pixels
     *        inside the box. Below 8 pixels it draws nothing.
     *
     * Styled `invert`, the box is filled and the spinner drawn in colour 0
     * (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    /** @brief What became of the last step taken. */
    enum class state : uint8_t {
        STOPPED,  ///< It was not drawn, so the spinner cannot be seen
        WAITING,  ///< Taken, and a frame asked for
        DRAWN,    ///< On the display
    };

    const u8g2gl_spinner_type* type_ = nullptr;  ///< How it is drawn; in flash
    uint16_t turn_duration_ms_ = 1000;           ///< For all the steps of a turn
    uint8_t step_ = 0;                           ///< 0 to 7, clockwise from the top
    state state_ = state::STOPPED;               ///< Whether it can be seen, as far as it knows
};

#endif // U8G2GL_SPINNER_H
