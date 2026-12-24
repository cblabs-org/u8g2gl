/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_meter/wd_meter.hpp
 * Purpose: The class of the layout + C++ widget <wd_meter> (design_spec §6.5):
 *          its <view> in wd_meter.xml is the initial layout, and this class
 *          moves, resizes and hides those elements at run time through the
 *          members its generated base, wd_meter_view, gives it.
 * Description: Records what it saw in its constructor and in on_view_ready(),
 *              so the C++ suite can prove the pointers are null in one and set
 *              and configured in the other, and exposes its members read-only
 *              so the suite can check each instance points at its own objects.
 *              on_size_changed() keeps the caption and panel as wide as the
 *              meter, the one place the class repositions its children.
 *              set_limit() is the setter of its `limit` prop, which init calls
 *              before on_view_ready(), so the hook records the value it saw.
 *              set_level() and set_online() are the setters of its bound props:
 *              the generated base's bind_level() and bind_online() call them
 *              with the subject's value, and this class declares no binding.
 *              They count their calls so the suite can see each one arrive.
 *
 * Exported Classes:
 * - wd_meter: A caption over a bordered panel holding a value
 */
#ifndef WD_METER_HPP
#define WD_METER_HPP

#include "../../generated/wd_meter_view.hpp"

/**
 * @brief A caption over a bordered panel holding a value, driven from C++.
 */
class wd_meter : public wd_meter_view {
public:
    wd_meter();

    // --- What the class saw, for the C++ suite ---

    /** @brief Whether every member was still null when the constructor ran. */
    bool members_null_at_construction() const { return members_null_at_construction_; }
    /** @brief Whether on_view_ready() has run. */
    bool is_ready() const { return ready_; }
    /** @brief Whether every member was set, and `value` configured, when it ran. */
    bool members_set_when_ready() const { return members_set_when_ready_; }
    /** @brief The limit on_view_ready() saw, or -1 before it has run. */
    int32_t limit_when_ready() const { return limit_when_ready_; }

    const u8g2gl_label* caption_element() const { return caption; }  ///< @brief The `caption` member.
    const u8g2gl_obj* panel_element() const { return panel; }        ///< @brief The `panel` member.
    const u8g2gl_label* value_element() const { return value; }      ///< @brief The nested `value` member.

    // --- Its prop ---

    /**
     * @brief The setter of the `limit` prop.
     * @param limit The highest value the meter shows.
     */
    void set_limit(int32_t limit) { limit_ = limit; }
    /** @brief The limit last set. */
    int32_t get_limit() const { return limit_; }

    // --- Its bound props (prop= bindings, written by the generated base) ---

    /**
     * @brief The setter of the `level` prop, which bind_level() calls.
     * @param level The value the meter shows.
     */
    void set_level(int32_t level) {
        level_ = level;
        ++level_calls_;
    }
    /** @brief The level last set. */
    int32_t get_level() const { return level_; }
    /** @brief How many times set_level() has been called. */
    int get_level_calls() const { return level_calls_; }

    /**
     * @brief The setter of the `online` prop, which bind_online() calls.
     * @param online False hides the value; true shows it.
     */
    void set_online(bool online);
    /** @brief Whether the meter was last set online. */
    bool is_online() const { return online_; }
    /** @brief How many times set_online() has been called. */
    int get_online_calls() const { return online_calls_; }

    // --- What the class does with its layout ---

    /**
     * @brief Show or hide the value inside the panel.
     * @param shown False hides it; the panel's border stays.
     */
    void show_value(bool shown);

    /**
     * @brief Move the caption right of its designed place.
     * @param dx Pixels right of the meter's left edge.
     */
    void slide_caption(int16_t dx);

    void on_view_ready() override;

protected:
    void on_size_changed() override;

private:
    bool members_null_at_construction_ = false;
    bool ready_ = false;
    bool members_set_when_ready_ = false;
    int32_t limit_ = 100;  // The manifest's default, which init does not restate.
    int32_t limit_when_ready_ = -1;
    int32_t level_ = 0;     // The manifest's default.
    bool online_ = true;    // The manifest's default.
    int level_calls_ = 0;
    int online_calls_ = 0;
};

#endif  // WD_METER_HPP
