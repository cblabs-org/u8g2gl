/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/radio/u8g2gl_radio.h
 *
 * Purpose: A radio button: one of several choices that are all in view, with a
 *          dot in the chosen one. A press chooses it, so it is never adjusted
 *          (§12.5). Allocates nothing ([D-1]) and never animates ([D-15]).
 *
 * Description: The u8g2gl_radio class: its caption, the value it stands for,
 *              the two-way binding that makes several a group, and its drawing
 *
 * Exported Classes:
 * - u8g2gl_radio: A round mark with a caption
 *
 *     Content:
 *     - set_text(), get_text(): The literal caption
 *
 *     State:
 *     - set_value(), get_value(): The value it stands for
 *     - is_on():                  Whether it is the chosen one
 *     - bind_value():             Belong to the group of an int subject
 *
 *     Input (§12.3):
 *     - on_press_input(): A press chooses it, writing a bound subject [u8g2gl_obj]
 *
 *     Lifecycle (overrides):
 *     - tick():   Always returns U8G2GL_IDLE [u8g2gl_obj]
 *     - render(): Draw the circle, the dot and the caption [u8g2gl_obj]
 */
#ifndef U8G2GL_RADIO_H
#define U8G2GL_RADIO_H

#include <cstdint>
#include "core/u8g2gl_obj.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief One of several choices: a circle with a dot in it when it is the
 *        chosen one, and a caption to its right.
 *
 * Radio buttons belong together when they are bound to the same subject and
 * each has a value of its own: the one whose value the subject holds is on, so
 * at most one ever is. There is no group to declare.
 *
 * The circle is as tall as the font's capital letters, level with them, and at
 * least 5 pixels. It takes its size from the font, so the element's own width
 * and height only place and clip it.
 */
class u8g2gl_radio : public u8g2gl_obj {
public:
    /** @brief An empty circle with no caption, that stands for 0 (§13.7). */
    u8g2gl_radio();

    // --- Content ---

    /**
     * @brief Set the caption. Stores the pointer; copies nothing.
     * @param text Null-terminated UTF-8, which must outlive its use, or nullptr
     *             for no caption.
     */
    void set_text(const char* text);

    /**
     * @brief The literal caption. While bind_text() is active the radio
     *        draws the bound subject instead.
     * @return The pointer set_text() was given, or nullptr.
     */
    const char* get_text() const;

    // --- State ---

    /**
     * @brief Set the value this radio stands for. Marks the frame dirty when
     *        that turns it on or off.
     * @param value The value it writes to its subject when it is pressed.
     */
    void set_value(int32_t value);

    /** @brief The value this radio stands for. */
    int32_t get_value() const;

    /** @brief Whether it is the chosen one. */
    bool is_on() const;

    /**
     * @brief Belong to the radio buttons bound to an int subject: on while the
     *        subject holds this one's value, and writing it on a press.
     *
     * The subject's current value is applied at once. Takes one binding-pool
     * slot and one observer slot on @p subject.
     *
     * @param subject Int subject, or an enum one, which holds its value's
     *                position. Must outlive this object.
     * @return false if @p subject is null, no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()), or the pool or the subject's observer
     *         capacity is exhausted; no binding is registered.
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    // --- Input ---

    /**
     * @brief Choose this one, because a press reached it while it held focus. A
     *        bound one writes its value to the subject, which turns the others
     *        off (§12.3). An unbound one only turns itself on.
     * @return Whether it was off, so `value_changed` does not fire for a press
     *         on the one already chosen.
     */
    bool on_press_input() override;

    // --- Lifecycle ---

    /**
     * @brief Nothing to advance.
     * @param now_ms Current timestamp in milliseconds (unused).
     * @return U8G2GL_IDLE.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the circle, its dot and the caption, centred vertically and
     *        starting `padding` pixels from the left.
     *
     * Focused, or styled `invert`, and not disabled, the whole element is
     * filled and its content drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    /**
     * @brief Observer callback for bind_value(); applies the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    /**
     * @brief Turn it on or off. Marks the frame dirty on a change.
     * @param on Whether it is the chosen one.
     */
    void set_on(bool on);

    const char* text_ = nullptr;  ///< The literal caption; not owned
    int32_t value_ = 0;           ///< The value it stands for
    bool on_ = false;             ///< Whether the subject holds it
};

#endif  // U8G2GL_RADIO_H
