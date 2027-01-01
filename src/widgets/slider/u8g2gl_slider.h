/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/slider/u8g2gl_slider.h
 *
 * Purpose: A slider: a track with a thumb on it, across or upright, for a value
 *          chosen by eye, such as a volume. Allocates nothing ([D-1]) and never
 *          animates ([D-15]).
 *
 * Description: The orientation type, and the u8g2gl_slider class: its
 *              orientation and its drawing
 *
 * Exported Types:
 * - u8g2gl_orientation_t: Across or upright
 *
 * Exported Classes:
 * - u8g2gl_slider: A track with a thumb
 *     - set_orientation(), get_orientation(): Across or upright
 *     - render(): Draw the track and the thumb [u8g2gl_obj]
 */
#ifndef U8G2GL_SLIDER_H
#define U8G2GL_SLIDER_H

#include <cstdint>
#include "widgets/range_control/u8g2gl_range_control.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Which way a slider runs.
 *
 * Enumerator spelling matches the manifest's
 * `emit="U8G2GL_ORIENTATION_{VALUE^^}"`.
 */
enum u8g2gl_orientation_t : uint8_t {
    U8G2GL_ORIENTATION_HORIZONTAL = 0,  ///< Lowest at the left. Default.
    U8G2GL_ORIENTATION_VERTICAL,        ///< Lowest at the bottom
};

/**
 * @brief A track with a thumb, whose place shows a value in a range.
 *
 * The track is thick from its lowest end to the thumb and thin after it. The
 * thumb is hollow, and solid while the value is being adjusted (§12.5).
 */
class u8g2gl_slider : public u8g2gl_range_control {
public:
    /** @brief A slider across, at 0 in a range of 0 to 100 (§13.7). */
    u8g2gl_slider();

    /**
     * @brief Set which way it runs. Marks the frame dirty on a change.
     * @param orientation Across or upright.
     */
    void set_orientation(u8g2gl_orientation_t orientation);

    /** @brief Which way it runs. */
    u8g2gl_orientation_t get_orientation() const;

    /**
     * @brief Draw the track and the thumb, `padding` pixels inside the box.
     *
     * At its lowest and highest values the thumb touches the ends. Focused, or
     * styled `invert`, and not disabled, the whole element is filled and its
     * content drawn in colour 0 (begin_inverted_box(), §12.2). The thumb is then
     * one pixel smaller on every side, unless that leaves less than 3 by 3, so
     * that a filled one at an end keeps an edge around it.
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    u8g2gl_orientation_t orientation_ = U8G2GL_ORIENTATION_HORIZONTAL;  ///< Which way it runs
};

#endif // U8G2GL_SLIDER_H
