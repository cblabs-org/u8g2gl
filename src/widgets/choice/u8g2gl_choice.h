/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/choice/u8g2gl_choice.h
 *
 * Purpose: What a selector and a list have in common: one of several options,
 *          chosen by its position and bound to an int subject. Next and
 *          previous only move a highlight; the press that finishes adjusting
 *          chooses, and a long press puts the highlight back (§12.5). Not an
 *          element of its own: each control derives from it and draws itself.
 *
 * Description: The u8g2gl_choice class: its options, its value, the two-way
 *              binding of that value, and its highlight
 *
 * Exported Classes:
 * - u8g2gl_choice: The base of a control that chooses one of several options
 *
 *     Content:
 *     - set_options(), get_options(): The written options, "Off|Low|High"
 *     - get_option_count():           How many there are now
 *
 *     Value:
 *     - set_value(), get_value(): The position of the chosen option, from 0
 *     - bind_value():             Drive it from an int subject
 *
 *     Input (§12.5):
 *     - set_cycle(), get_cycle(): Whether the ends lead round to each other
 *     - on_adjust_input():        Move the highlight, choose, or put it back [u8g2gl_obj]
 *
 *     Lifecycle (overrides):
 *     - tick(): Always returns U8G2GL_IDLE [u8g2gl_obj]
 *
 *     For the controls (protected):
 *     - option_text():  (virtual) One option's text
 *     - count():        (virtual) How many options there are
 *     - shown():        The option to draw as the current one
 *     - keep_highlight_inside(): After the options changed
 */
#ifndef U8G2GL_CHOICE_H
#define U8G2GL_CHOICE_H

#include <cstdint>
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_options.h"

/**
 * @brief The base of a control whose value is the position of one of several
 *        options.
 *
 * Starts at option 0, with no options. The control never animates.
 */
class u8g2gl_choice : public u8g2gl_obj {
public:
    // --- Content ---

    /**
     * @brief Set the options. Stores the pointer; copies nothing.
     * @param options Options with a bar between them, "Off|Low|High"
     *                (u8g2gl_options.h), which must outlive their use, or
     *                nullptr for none.
     */
    void set_options(const char* options);

    /** @brief The pointer set_options() was given, or nullptr. */
    const char* get_options() const;

    /** @brief How many options there are now, wherever they come from. */
    uint16_t get_option_count() const;

    // --- Value ---

    /**
     * @brief Choose an option, and move the highlight to it. Marks the frame
     *        dirty on a change.
     *
     * One outside the options is shown at the nearest. A bound subject is not
     * written: only the user's input does that.
     *
     * @param value Its position, from 0.
     */
    void set_value(int32_t value);

    /**
     * @brief The position of the chosen option, as it was set or chosen. While
     *        the user moves the highlight it stays, until their press.
     */
    int32_t get_value() const;

    /**
     * @brief Drive the value from an int subject, and write it when the user
     *        chooses.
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
     * @brief Set whether next on the last option goes to the first, and
     *        previous on the first to the last.
     * @param on true to go round, false to stop at the ends.
     */
    void set_cycle(bool on);

    /** @brief Whether the ends lead round to each other. */
    bool get_cycle() const;

    /**
     * @brief Move the highlight on a step, choose it on the finishing press, or
     *        put it back when adjusting stops (§12.5). A bound control writes
     *        its subject when it chooses, so everything else bound to that
     *        subject changes too.
     * @param what What happened.
     * @return For a start, true: it can be adjusted. For a step, false: nothing
     *         is chosen yet. For a finish, whether the value changed, which
     *         fires `value_changed`.
     */
    bool on_adjust_input(u8g2gl_adjust_t what) override;

    // --- Lifecycle ---

    /**
     * @brief Nothing to advance.
     * @param now_ms Current timestamp in milliseconds (unused).
     * @return U8G2GL_IDLE.
     */
    uint32_t tick(uint32_t now_ms) override;

protected:
    /** @brief Only a control that draws itself is built. */
    u8g2gl_choice();

    /** @brief How many options there are. The default counts the written ones. */
    virtual uint16_t count() const;

    /**
     * @brief One option's text. The default copies a written one.
     * @param index  Which, less than count().
     * @param buffer U8G2GL_OPTION_TEXT_SIZE bytes the text may be put in.
     * @return The text, at @p buffer or elsewhere, never nullptr.
     */
    virtual const char* option_text(uint16_t index, char* buffer) const;

    /**
     * @brief The option to draw as the current one: the highlighted one while
     *        the user is choosing, otherwise the chosen one; the nearest when
     *        it is outside the options, and 0 when there are none.
     */
    uint16_t shown() const;

    /**
     * @brief Bring the highlight back inside the options after they became
     *        fewer. The value stays: only the user or the sketch changes it.
     */
    void keep_highlight_inside();

private:
    /**
     * @brief Observer callback for bind_value(); applies the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    const char* options_ = nullptr;  ///< The written options, in flash; not owned
    int32_t value_ = 0;              ///< As it was set, which may be outside the options
    int32_t highlight_ = 0;          ///< Where the user has moved to; equal to value_ until they do
    bool cycle_ = false;             ///< Whether the ends lead round
};

#endif  // U8G2GL_CHOICE_H
