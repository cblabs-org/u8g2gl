/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/range_control/u8g2gl_range_control.h
 *
 * Purpose: What a slider and a number stepper have in common: a whole number in
 *          a range, bound to an int subject, that next and previous change one
 *          step at a time (§12.5). Not an element of its own: each control
 *          derives from it and draws itself.
 *
 * Description: The u8g2gl_range_control class: its range, its value, the
 *              two-way binding of that value, and its steps
 *
 * Exported Classes:
 * - u8g2gl_range_control: The base of a control with a number in a range
 *
 *     Value:
 *     - set_range(), get_range(): The range, a constant that outlives the control
 *     - set_value(), get_value(): The value, shown inside the range
 *     - bind_value():             Drive the value from an int subject
 *
 *     Input (§12.5):
 *     - on_adjust_input(): One step, writing a bound subject [u8g2gl_obj]
 *
 *     Lifecycle (overrides):
 *     - tick(): Always returns U8G2GL_IDLE [u8g2gl_obj]
 */
#ifndef U8G2GL_RANGE_CONTROL_H
#define U8G2GL_RANGE_CONTROL_H

#include <cstdint>
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_range.h"

/**
 * @brief The base of a control whose value is a whole number in a range.
 *
 * Starts at 0, in a range of 0 to 100 with a step of 1. The control never
 * animates: its value follows the input at once.
 */
class u8g2gl_range_control : public u8g2gl_obj {
public:
    /**
     * @brief Set the range. Stores a pointer; copies nothing.
     * @param range The range, e.g. `u8g2gl_range_of<0, 10>::value`. Must outlive this
     *              control.
     */
    void set_range(const u8g2gl_range& range);

    /** @brief Refused: a temporary range would be gone before it was used. */
    void set_range(const u8g2gl_range&& range) = delete;

    /** @brief The range in use. */
    const u8g2gl_range& get_range() const;

    /**
     * @brief Set the value. Marks the frame dirty on a change.
     *
     * One outside the range is shown at the nearest end. A bound subject is
     * not written: only the user's input does that.
     *
     * @param value The new value.
     */
    void set_value(int32_t value);

    /** @brief The value as shown, always inside the range. */
    int32_t get_value() const;

    /**
     * @brief Drive the value from an int subject, and write it at every step.
     *
     * The subject's current value is applied at once. Takes one binding-pool
     * slot and one observer slot on @p subject.
     *
     * @param subject Int subject. Must outlive this object.
     * @return false if @p subject is null, no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()), or the pool or the subject's observer
     *         capacity is exhausted; no binding is registered.
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    /**
     * @brief Take one step, because next or previous reached this control
     *        while it was being adjusted (§12.5). A bound one writes its
     *        subject, so everything else bound to that subject changes too.
     * @param what What happened.
     * @return For a start, true: it can be adjusted. For a step, whether the
     *         value changed, which fires `value_changed`.
     */
    bool on_adjust_input(u8g2gl_adjust_t what) override;

    /**
     * @brief Nothing to advance.
     * @param now_ms Current timestamp in milliseconds (unused).
     * @return U8G2GL_IDLE.
     */
    uint32_t tick(uint32_t now_ms) override;

protected:
    /** @brief Only a control that draws itself is built. */
    u8g2gl_range_control();

private:
    /**
     * @brief Observer callback for bind_value(); applies the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    const u8g2gl_range* range_ = &u8g2gl_range_of<0, 100>::value;  ///< In flash; not owned
    int32_t value_ = 0;  ///< As it was set, which may be outside the range
};

#endif // U8G2GL_RANGE_CONTROL_H
