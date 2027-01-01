/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/signal/u8g2gl_signal.h
 *
 * Purpose: The strength of a radio signal in four steps: bars, as for a mobile
 *          network, or a fan, as for Wi-Fi. Takes the strength as the radio
 *          gives it. Allocates nothing ([D-1]) and never animates ([D-15]).
 *
 *          Each kind is reached through a pointer that only the setter's
 *          argument names, as a chart's is, so firmware holds the kinds it uses.
 *
 * Description: The two kinds, and the u8g2gl_signal class
 *
 * Exported Types:
 * - u8g2gl_signal_type: One kind of signal
 *
 * Exported Constants:
 * - u8g2gl_signal_bars, u8g2gl_signal_wifi: The two kinds
 *
 * Exported Functions:
 * - u8g2gl_signal_cross(): The cross both draw when the strength is not known
 *
 * Exported Classes:
 * - u8g2gl_signal: A signal's strength
 *     - set_type():                Bars or a fan
 *     - set_range(), get_range():  The strengths of the first and the last step
 *     - set_value(), get_level():  The strength, and the step it shows
 *     - bind_value():              Follow a subject, without flickering
 *     - tick(), render() [u8g2gl_obj]
 */
#ifndef U8G2GL_SIGNAL_H
#define U8G2GL_SIGNAL_H

#include <cstdint>

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_range.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief One kind of signal: a constant in flash.
 *
 * Name one of the two below. Naming it is what links its drawing.
 */
struct u8g2gl_signal_type {
    /** Draws a level, 0 to 4 or -1 for not known, in a box and in the colour already set. */
    void (*draw)(U8G2& display, int16_t x, int16_t y, int16_t width, int16_t height, int8_t level);
};

/** Four bars, each taller than the last; an unlit one is only its foot. */
extern const u8g2gl_signal_type u8g2gl_signal_bars;

/** A dot with up to three arcs over it. The dot is always there, so levels 0 and 1 look the same. */
extern const u8g2gl_signal_type u8g2gl_signal_wifi;

/**
 * @brief Draw a cross one pixel thick, each pixel once.
 * @param display U8G2 display context, its draw colour set.
 * @param x       Left edge.
 * @param y       Top edge.
 * @param size    Its width and height.
 */
void u8g2gl_signal_cross(U8G2& display, int16_t x, int16_t y, int16_t size);

/**
 * @brief The strength of a signal, in four steps.
 *
 * Starts with a range of -90 to -50, which suits Wi-Fi in dBm, with a strength
 * that is not known, and with no kind: until set_type() it draws nothing.
 */
class u8g2gl_signal : public u8g2gl_obj {
public:
    /** @brief A signal of no kind yet, whose strength is not known (§13.7). */
    u8g2gl_signal();

    /**
     * @brief Set how it is drawn.
     * @param type u8g2gl_signal_bars or u8g2gl_signal_wifi.
     */
    void set_type(const u8g2gl_signal_type& type);

    /** @brief Refused: a temporary kind would be gone before it was drawn. */
    void set_type(const u8g2gl_signal_type&& type) = delete;

    /**
     * @brief Set the strengths of the first and the last step. Stores a pointer.
     * @param range At its lowest value one step is lit, and at its highest all
     *              four. Its step is not used. Must outlive this signal.
     */
    void set_range(const u8g2gl_range& range);

    /** @brief Refused: a temporary range would be gone before it was used. */
    void set_range(const u8g2gl_range&& range) = delete;

    /** @brief The range in use. */
    const u8g2gl_range& get_range() const { return *range_; }

    /**
     * @brief Set the strength, and show exactly its step.
     *
     * U8G2GL_NO_READING is a strength that is not known. So is 0 or more when
     * the whole range is below zero: no radio receives that much, and
     * `WiFi.RSSI()` gives 0 while it is not connected.
     *
     * @param value The strength, in the range's unit.
     */
    void set_value(int32_t value);

    /** @brief The step it shows: 0 to 4, or -1 when the strength is not known. */
    int8_t get_level() const;

    /**
     * @brief Follow an int subject's strength.
     *
     * A strength that hovers between two steps does not flicker: the step shown
     * changes only when the strength is a quarter of a step past the line.
     *
     * @param subject The subject. Must outlive this signal.
     * @return false if it could not be bound (u8g2gl_obj::add_value_binding()).
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    /** @brief Never animates. @return U8G2GL_IDLE. */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the signal, `padding` pixels inside its box.
     *
     * Focused, or styled `invert`, and not disabled, the box is filled and the
     * signal drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    // u8g2gl_signal::level_of
    // The step of any strength. 64 bits, so that a margin can be added to one.
    int8_t level_of(int64_t value) const;

    /**
     * @brief Observer callback for bind_value().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    const u8g2gl_signal_type* type_ = nullptr;                      ///< How it is drawn; in flash
    const u8g2gl_range* range_ = &u8g2gl_range_of<-90, -50>::value;  ///< In flash; not owned
    int32_t value_ = U8G2GL_NO_READING;  ///< The last strength that was shown, so its step is the one on the display
};

#endif // U8G2GL_SIGNAL_H
