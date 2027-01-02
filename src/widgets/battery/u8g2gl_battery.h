/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/battery/u8g2gl_battery.h
 *
 * Purpose: A battery that fills pixel by pixel with a percentage, and has a look
 *          of its own for low, charging and not known. Allocates nothing ([D-1])
 *          and neither blinks nor animates ([D-15]).
 *
 * Description: The u8g2gl_battery class: its level, its two bindings and its
 *              drawing
 *
 * Exported Classes:
 * - u8g2gl_battery: A battery's outline, level and mark
 *     - set_value(), get_value(), bind_value(): The percentage, or unknown
 *     - set_charging(), get_charging(), bind_charging(): Whether it is charging
 *     - set_low_value(), get_low_value(): The percentage it is low from
 *     - set_orientation(), get_orientation(): Lying or standing
 *     - tick(), draws_own_outline(), render() [u8g2gl_obj]
 */
#ifndef U8G2GL_BATTERY_H
#define U8G2GL_BATTERY_H

#include <cstdint>

#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_orientation.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A battery: its level, and whether it is low, charging or not known.
 *
 * Starts unknown, which shows a question mark. A low one shows an exclamation
 * mark and a charging one a bolt, whatever else is true of it.
 */
class u8g2gl_battery : public u8g2gl_obj {
public:
    /** @brief A lying battery whose level is not known, low from 20 (§13.7). */
    u8g2gl_battery();

    /**
     * @brief Set the level. Marks the frame dirty only if the picture changes.
     * @param percent 0 to 100. Above is full. Any number below 0, and so
     *                U8G2GL_NO_READING too, is a level that is not known.
     */
    void set_value(int32_t percent);

    /** @brief The level, 0 to 100, or -1 if it is not known. */
    int8_t get_value() const;

    /**
     * @brief Follow an int subject's level.
     * @param subject The subject. Must outlive this battery.
     * @return false if it could not be bound (u8g2gl_obj::add_value_binding()).
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    /**
     * @brief Set whether it is charging. Marks the frame dirty on a change.
     * @param charging Whether to show the bolt.
     */
    void set_charging(bool charging);

    /** @brief Whether it is charging. */
    bool get_charging() const;

    /**
     * @brief Follow a bool subject: true is charging.
     * @param subject The subject. Must outlive this battery.
     * @return false if it could not be bound (u8g2gl_obj::add_value_binding()).
     */
    bool bind_charging(u8g2gl_subject_bool_base* subject);

    /**
     * @brief Set the level at which, and below which, it is low.
     * @param percent 0 to 100, held to that. At 0 only an empty one is low.
     */
    void set_low_value(int32_t percent);

    /** @brief The highest level that is low. */
    uint8_t get_low_value() const;

    /**
     * @brief Set which way it lies. Marks the frame dirty on a change.
     * @param orientation Lying with its contact at the right, or standing with
     *                    it at the top.
     */
    void set_orientation(u8g2gl_orientation_t orientation);

    /** @brief Which way it lies. */
    u8g2gl_orientation_t get_orientation() const;

    /** @brief Never animates. @return U8G2GL_IDLE. */
    uint32_t tick(uint32_t now_ms) override;

    /** @brief true: its own frame is where a style's `border` would be. */
    bool draws_own_outline() const override;

    /**
     * @brief Draw the battery, `padding` pixels inside its box.
     *
     * Any level above 0 lights at least one column, or one row of a standing
     * one, and only 100 lights them all. Focused, or styled `invert`, and not
     * disabled, the box is filled and the battery drawn in colour 0
     * (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    // u8g2gl_battery::filled
    // How many pixels of its length a level lights, for the size it has now.
    int16_t filled(uint8_t level) const;

    /**
     * @brief Observer callback for bind_value().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    /**
     * @brief Observer callback for bind_charging().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_charging_changed(void* binding);

    static constexpr uint8_t UNKNOWN = 255;  ///< The level when it is not known

    uint8_t level_ = UNKNOWN;                                           ///< 0 to 100, or UNKNOWN
    uint8_t low_ = 20;                                                  ///< The highest level that is low
    bool charging_ = false;                                             ///< Whether it shows the bolt
    u8g2gl_orientation_t orientation_ = U8G2GL_ORIENTATION_HORIZONTAL;  ///< Which way it lies
};

#endif // U8G2GL_BATTERY_H
