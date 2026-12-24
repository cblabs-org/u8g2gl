/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/switch/u8g2gl_switch.h
 *
 * Purpose: Binary toggle indicator widget for monochrome displays. Provides
 *          u8g2gl_switch, visually indicating a two-state boolean value via an
 *          outer rounded rectangle track and an inner rounded thumb handle
 *          (positioned left when off, right when on). Operates with zero heap
 *          allocations ([D-1], [PD-3]) and static lifecycle returning
 *          U8G2GL_IDLE to maximize low-power microcontroller sleep ([D-15]).
 *
 * Description: Declarations for the u8g2gl_switch widget class, boolean state
 *              accessors, static lifecycle guarantees, and style-driven rendering.
 *
 * Exported Classes:
 * - u8g2gl_switch: Toggle switch indicator widget inheriting from u8g2gl_obj.
 *
 *     State:
 *     - set_value(): Set binary switch state (true = on, false = off)
 *     - get_value(): Retrieve current switch state
 *
 *     Binding:
 *     - bind_value(): Drive the state from a bool subject
 *
 *     Input (§12.3):
 *     - on_press_input(): A press on the focused switch toggles it, writing a [u8g2gl_obj]
 *                         bound subject
 *
 *     Lifecycle (overrides):
 *     - tick():   Advance animation state; always returns U8G2GL_IDLE [u8g2gl_obj]
 *     - render(): Draw switch track and handle to U8G2 display buffer [u8g2gl_obj]
 *     - draws_own_outline(): Always true: the track frames the box, so the [u8g2gl_obj]
 *                            framework's style `border` outline is skipped
 */
#ifndef U8G2GL_SWITCH_H
#define U8G2GL_SWITCH_H

#include <cstdint>
#include "core/u8g2gl_obj.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Binary toggle visual indicator widget.
 *
 * Renders an on/off toggle switch on monochrome U8G2 displays. The switch consists
 * of an outer rounded rectangle track and an inner filled rounded rectangle handle
 * (thumb) positioned on the left when OFF and on the right when ON.
 */
class u8g2gl_switch : public u8g2gl_obj {
public:
    /**
     * @brief Default constructor.
     *
     * Constructs a switch with state OFF (false) and default coordinates/flags.
     * Conforms to the §13.7 declarative instantiation contract.
     */
    u8g2gl_switch() = default;

    // --- State ---

    /**
     * @brief Set the binary toggle state of the switch.
     *
     * Updates the internal boolean state and marks the widget dirty to request
     * a redraw on the next frame pass if the value changed.
     *
     * @param on True for ON (thumb right), false for OFF (thumb left).
     */
    void set_value(bool on);

    /**
     * @brief Retrieve the current switch toggle state.
     *
     * @return True if ON, false if OFF.
     */
    bool get_value() const;

    // --- Binding ---

    /**
     * @brief Drive the switch state from a bool subject.
     *
     * The subject's current value is applied at once, and every later change
     * goes through set_value(), so the frame is marked dirty only when the
     * state actually changes.
     *
     * Consumes one binding-pool slot and one observer slot on @p subject.
     *
     * @param subject Bool subject. Must outlive this object.
     * @return false if @p subject is null, no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()), or the pool or the subject's observer
     *         capacity is exhausted; no binding is registered.
     */
    bool bind_value(u8g2gl_subject_bool_base* subject);

    // --- Input ---

    /**
     * @brief Toggle, because a press reached this switch while it held focus.
     *
     * When the switch is bound to a bool subject (bind_value()), the toggle
     * writes the subject through its ordinary setter, so every other binding
     * of that subject updates and this switch follows through its own
     * observer. That is the one place a binding works both ways (§12.3). An
     * unbound switch toggles its own state.
     *
     * @return true: a toggle always changes the value, so the switch's
     *         `value_changed` events fire.
     */
    bool on_press_input() override;

    // --- Lifecycle ---

    /**
     * @brief Advance animation state and report next deadline.
     *
     * The switch widget represents a static two-state visual indicator without
     * active animation. Always returns U8G2GL_IDLE to allow the MCU to enter
     * low-power sleep ([D-15]).
     *
     * @param now_ms Current timestamp in milliseconds (unused).
     * @return U8G2GL_IDLE indicating no scheduled animation frames.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Render the switch widget into the U8G2 display buffer.
     *
     * Draws the outer rounded rectangle track covering the widget's bounds,
     * then draws the inner filled rounded rectangle handle positioned left (OFF)
     * or right (ON). Honors resolved styling (draw color and corner radius).
     * Drawn inverted — the track filled with drawRBox and the handle in draw
     * color 0 — when the switch is not disabled and either its style sets
     * `invert` or it holds focus with no focus style (draws_inverted(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

    /**
     * @brief Report that render() already frames this element's box.
     *
     * The track is a rounded frame on the switch's own box, on every render, so a style's `border` outline (§10) would draw
     * those pixels a second time. Under `draw_color` xor the second pass erases
     * the first. In colours 0 and 1 it would add a square box around the pill, because the outline takes the style's radius while the track defaults to half the height. So the framework
     * leaves the outline out, and `border` adds nothing here.
     *
     * @return true, always.
     */
    bool draws_own_outline() const override;

private:
    /**
     * @brief Observer callback for bind_value(); applies the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    bool value_ = false;  ///< Switch state: false = OFF, true = ON
};

#endif // U8G2GL_SWITCH_H
