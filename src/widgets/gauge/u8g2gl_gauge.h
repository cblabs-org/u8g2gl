/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/gauge/u8g2gl_gauge.h
 *
 * Purpose: A gauge: a value shown on a dial, by a needle over a scale of ticks or
 *          by an arc that fills. Everything about it that is settled in the
 *          design is one constant in flash, its u8g2gl_dial, and the gauge holds
 *          a pointer to it. Allocates nothing ([D-1]), never animates and takes
 *          no input.
 *
 *          The constant also names the function that draws the style, and
 *          nothing else does, so a design links only the styles it uses.
 *
 * Description: The dial constant and how to name one, the three functions that
 *              draw one, and the u8g2gl_gauge class
 *
 * Exported Types:
 * - u8g2gl_dial:       How a gauge looks: its style, angles and sizes
 * - u8g2gl_dial_place: Where one gauge's dial is, and how far its value turns
 * - u8g2gl_dial_draw_fn: What a style's drawing function looks like
 *
 * Exported Templates:
 * - u8g2gl_dial_of<...>::value: The one constant in flash for a dial
 *
 * Exported Functions (each a style; name one in a dial, never call it):
 * - u8g2gl_gauge_needle(): Ticks, and a tapered needle on a hub
 * - u8g2gl_gauge_line():   Ticks, and a needle one pixel wide
 * - u8g2gl_gauge_arc():    An arc filled as far as the value
 *
 * Exported Classes:
 * - u8g2gl_gauge: A value shown on a dial
 *     - set_dial(), get_dial():   How it looks
 *     - set_range(), get_range(): The lowest and highest values
 *     - set_value(), get_value(), bind_value(): The value
 *     - tick():   Nothing to animate [u8g2gl_obj]
 *     - render(): Draw the dial [u8g2gl_obj]
 */
#ifndef U8G2GL_GAUGE_H
#define U8G2GL_GAUGE_H

#include <cstdint>
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_range.h"

// Forward declaration of U8G2 display class
class U8G2;
struct u8g2gl_dial;

/** @brief Where one gauge's dial is, and how far round its value is, in degrees. */
struct u8g2gl_dial_place {
    int16_t x;       ///< The centre
    int16_t y;       ///< The centre
    int16_t radius;  ///< The dial's outer radius, at least 1
    int16_t start;   ///< Where the lowest value is
    int16_t sweep;   ///< From the lowest value to the highest, clockwise, 0 to 360
    int16_t turned;  ///< From the lowest value to the one shown, 0 to `sweep`
};

/** @brief Draws one style of gauge, in the display's current colour. */
using u8g2gl_dial_draw_fn = void (*)(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial);

/**
 * @brief How a gauge looks: everything its design settles, for flash.
 *
 * Angles are u8g2gl_draw_arc()'s: degrees, 0 at 3 o'clock, clockwise. A size of
 * 0 follows the dial's own, so one constant suits a small gauge and a large one.
 */
struct u8g2gl_dial {
    u8g2gl_dial_draw_fn draw;  ///< The style
    int16_t start_angle;       ///< Where the lowest value is
    int16_t end_angle;         ///< Where the highest is, reached clockwise
    uint8_t ticks;             ///< How many ticks, both ends included; 0 draws none
    uint8_t major_every;       ///< Every how many ticks a longer one comes; 0 for never
    uint8_t tick_length;       ///< In pixels; 0 to suit the dial
    uint8_t major_length;      ///< The longer ticks; 0 to suit the dial
    uint8_t needle_length;     ///< From the centre; 0 to end just short of the ticks
    uint8_t needle_width;      ///< At the hub; 0 to suit the dial
    uint8_t arc_width;         ///< The filled arc's thickness; 0 to suit the dial
    bool track;                ///< Whether a thin line shows the part not filled
};

/**
 * @brief The constant for one dial, as u8g2gl_range_of is for a range.
 *
 * Gauges that look the same share its 16 bytes of flash. A static member,
 * because C++11 has no variable templates.
 *
 * @code
 * gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_needle>::value);
 * @endcode
 */
template <u8g2gl_dial_draw_fn Draw, int16_t Start = 135, int16_t End = 45, uint8_t Ticks = 11, uint8_t MajorEvery = 5,
          uint8_t TickLength = 0, uint8_t MajorLength = 0, uint8_t NeedleLength = 0, uint8_t NeedleWidth = 0,
          uint8_t ArcWidth = 0, bool Track = true>
struct u8g2gl_dial_of {
    static constexpr u8g2gl_dial value = {Draw,        Start,        End,         Ticks,    MajorEvery, TickLength,
                                          MajorLength, NeedleLength, NeedleWidth, ArcWidth, Track};
};
template <u8g2gl_dial_draw_fn Draw, int16_t Start, int16_t End, uint8_t Ticks, uint8_t MajorEvery, uint8_t TickLength,
          uint8_t MajorLength, uint8_t NeedleLength, uint8_t NeedleWidth, uint8_t ArcWidth, bool Track>
constexpr u8g2gl_dial u8g2gl_dial_of<Draw, Start, End, Ticks, MajorEvery, TickLength, MajorLength, NeedleLength,
                                     NeedleWidth, ArcWidth, Track>::value;

/** @brief The `needle` style: ticks, and a tapered needle on a round hub. */
void u8g2gl_gauge_needle(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial);

/** @brief The `line` style: ticks, and a needle one pixel wide, for a small dial. */
void u8g2gl_gauge_line(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial);

/** @brief The `arc` style: an arc filled as far as the value, with a thin track after it. */
void u8g2gl_gauge_arc(U8G2& display, const u8g2gl_dial_place& place, const u8g2gl_dial& dial);

/**
 * @brief A whole number in a range, shown on a dial.
 *
 * The dial is the largest circle that fits the box, `padding` pixels inside it
 * and centred. A value outside the range shows at the nearest end.
 */
class u8g2gl_gauge : public u8g2gl_obj {
public:
    /** @brief A gauge at 0 in a range of 0 to 100. Draws nothing until set_dial(). */
    u8g2gl_gauge();

    /**
     * @brief Set how it looks. Marks the frame dirty.
     * @param dial A constant that outlives the gauge; name one with u8g2gl_dial_of.
     */
    void set_dial(const u8g2gl_dial& dial);

    /** @brief How it looks; a dial whose `draw` is null before set_dial(). */
    const u8g2gl_dial& get_dial() const;

    /**
     * @brief Set the lowest and highest values. The step is not used. Marks the
     *        frame dirty.
     * @param range A constant that outlives the gauge; name one with u8g2gl_range_of.
     */
    void set_range(const u8g2gl_range& range);

    /** @brief The lowest and highest values. */
    const u8g2gl_range& get_range() const;

    /**
     * @brief Set the value. Marks the frame dirty on a change.
     * @param value Any value; kept as given, and shown inside the range.
     */
    void set_value(int32_t value);

    /** @brief The value as set, which may be outside the range. */
    int32_t get_value() const;

    /**
     * @brief Follow an int subject's value.
     *
     * Applied at once. Consumes one binding-pool slot and one observer slot.
     *
     * @param subject Int subject. Must outlive this object.
     * @return false if @p subject is null, or the binding pool or the subject's
     *         observers are full; nothing is then bound.
     */
    bool bind_value(u8g2gl_subject_int_base* subject);

    /** @brief Nothing to animate. @return U8G2GL_IDLE always. */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the dial.
     *
     * Focused, or styled `invert`, and not disabled, the whole box is filled
     * and the dial drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    /**
     * @brief Observer callback for bind_value().
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_value_changed(void* binding);

    const u8g2gl_dial* dial_;    ///< How it looks, in flash
    const u8g2gl_range* range_;  ///< The lowest and highest values, in flash
    int32_t value_ = 0;          ///< The value as set
};

#endif // U8G2GL_GAUGE_H
