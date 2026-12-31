/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/checkbox/u8g2gl_checkbox.h
 *
 * Purpose: A checkbox: a square that is ticked or empty, with a caption to its
 *          right. A press ticks or clears it, as a press toggles a switch, so
 *          it is never adjusted (§12.4). Allocates nothing ([D-1]) and never
 *          animates ([D-15]).
 *
 * Description: The u8g2gl_checkbox class: its caption, its state, the two-way
 *              binding of that state, and its drawing
 *
 * Exported Classes:
 * - u8g2gl_checkbox: A tick box with a caption
 *
 *     Content:
 *     - set_text(), get_text(): The literal caption
 *
 *     State:
 *     - set_value(), get_value(): Ticked (true) or empty (false)
 *     - bind_value():             Drive the state from a bool subject
 *
 *     Input (§12.3):
 *     - on_press_input(): A press ticks or clears it, writing a bound [u8g2gl_obj]
 *                         subject
 *
 *     Lifecycle (overrides):
 *     - tick():   Always returns U8G2GL_IDLE [u8g2gl_obj]
 *     - render(): Draw the box, the tick and the caption [u8g2gl_obj]
 */
#ifndef U8G2GL_CHECKBOX_H
#define U8G2GL_CHECKBOX_H

#include <cstdint>
#include "core/u8g2gl_obj.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A box that is ticked or empty, with a caption to its right.
 *
 * The box is a square as tall as the font's capital letters, level with them,
 * and at least 5 pixels, the smallest that holds a tick. It takes its size from
 * the font, so the element's own width and height only place and clip it.
 */
class u8g2gl_checkbox : public u8g2gl_obj {
public:
    /** @brief An empty box with no caption (§13.7). */
    u8g2gl_checkbox();

    // --- Content ---

    /**
     * @brief Set the caption. Stores the pointer; copies nothing.
     * @param text Null-terminated UTF-8, which must outlive its use, or nullptr
     *             for no caption.
     */
    void set_text(const char* text);

    /**
     * @brief The literal caption. While bind_text() is active the checkbox
     *        draws the bound subject instead.
     * @return The pointer set_text() was given, or nullptr.
     */
    const char* get_text() const;

    // --- State ---

    /**
     * @brief Tick or clear the box. Marks the frame dirty on a change.
     * @param on true for ticked, false for empty.
     */
    void set_value(bool on);

    /** @brief Whether the box is ticked. */
    bool get_value() const;

    /**
     * @brief Drive the state from a bool subject, and write it on a press.
     *
     * The subject's current value is applied at once. Takes one binding-pool
     * slot and one observer slot on @p subject.
     *
     * @param subject Bool subject. Must outlive this object.
     * @return false if @p subject is null, no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()), or the pool or the subject's observer
     *         capacity is exhausted; no binding is registered.
     */
    bool bind_value(u8g2gl_subject_bool_base* subject);

    // --- Input ---

    /**
     * @brief Tick or clear, because a press reached this checkbox while it held
     *        focus. A bound one writes its subject, so everything else bound to
     *        that subject changes too (§12.3).
     * @return true: the value always changes, so `value_changed` fires.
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
     * @brief Draw the box, its tick and the caption, centred vertically and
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

    const char* text_ = nullptr;  ///< The literal caption; not owned
    bool value_ = false;          ///< Ticked or empty
};

#endif // U8G2GL_CHECKBOX_H
