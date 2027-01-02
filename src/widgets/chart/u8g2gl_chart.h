/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/chart/u8g2gl_chart.h
 *
 * Purpose: A chart draws a series of readings: as a line with the newest at the
 *          right, as bars, or as a trace that overwrites itself from left to
 *          right. Allocates nothing ([D-1]) and never animates ([D-15]).
 *
 *          The kind, the automatic scale and the numbers are each reached
 *          through a pointer that only the setter's argument names, so firmware
 *          holds the parts its charts use and no others. They are not classes,
 *          as a scrolling label is, because the canvas builds one class that can
 *          do everything an element can, and a chart changes kind there.
 *
 * Description: The parts a chart is put together from, and the class. The marks
 *              above bars are u8g2gl_peak_chart's.
 *
 * Exported Types:
 * - u8g2gl_chart_area: Where the readings are drawn, and between which values
 *     - place(): A value as a distance from the bottom
 * - u8g2gl_chart_type: One kind of chart
 * - u8g2gl_chart_scale_t: How a chart finds its lowest and highest value
 * - u8g2gl_chart_numbers_t: What writes the scale's numbers
 *
 * Exported Constants:
 * - u8g2gl_chart_line, u8g2gl_chart_trace, u8g2gl_chart_bar: The three kinds
 * - u8g2gl_chart_scale_fixed: The range as it was set
 *
 * Exported Functions:
 * - u8g2gl_chart_scale_auto(): A round scale that holds every reading
 * - u8g2gl_chart_numbers():    The scale's two numbers, at the left
 * - u8g2gl_chart_bar_place():  Where one bar stands
 *
 * Exported Classes:
 * - u8g2gl_chart: A chart of one series
 *     What it shows:
 *     - set_type():        Line, trace or bars
 *     - bind_series():     The series it draws
 *     Its scale:
 *     - set_range(), get_range(): The lowest and highest value
 *     - set_scale():       Fixed, or automatic
 *     - set_show_range():  Write the two numbers beside it
 *     - set_decimals():    Where their decimal point goes
 *     - set_grid_lines():  Dotted lines across it
 *     Bars:
 *     - set_bar_gap():     The space between two
 *     Lifecycle (overrides):
 *     - render(): Draw the chart [u8g2gl_obj]
 */
#ifndef U8G2GL_CHART_H
#define U8G2GL_CHART_H

#include <cstdint>

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_range.h"

// Forward declaration of U8G2 display class
class U8G2;

/** @brief Where the readings are drawn, and the values at its bottom and top. */
struct u8g2gl_chart_area {
    int16_t x;        ///< Left edge, on the display
    int16_t y;        ///< Top edge, on the display
    int16_t width;    ///< In pixels
    int16_t height;   ///< In pixels
    int32_t lowest;   ///< The value at the bottom
    int32_t highest;  ///< The value at the top

    /**
     * @brief A value as a distance from the bottom, rounded to the nearest pixel.
     * @param value  Any value. One off the scale is at the end it is nearest to.
     * @param pixels The distance of the highest value.
     * @return 0 to @p pixels.
     */
    int16_t place(int32_t value, int16_t pixels) const;
};

/**
 * @brief One kind of chart: a constant in flash.
 *
 * Name one of the three below. Naming it is what links its drawing.
 */
struct u8g2gl_chart_type {
    /** Draws the readings of a series that has some, in the colour already set. */
    void (*draw)(U8G2& display, const u8g2gl_series_base& series, const u8g2gl_chart_area& area, uint8_t bar_gap);
    /** Whether it stands on zero, so that an automatic scale has to show it. */
    bool from_zero;
};

/** A line, the newest reading at the right. */
extern const u8g2gl_chart_type u8g2gl_chart_line;

/** A line that stays still, where each new reading overwrites the oldest. */
extern const u8g2gl_chart_type u8g2gl_chart_trace;

/** One bar for each place in the series, the newest at the right. */
extern const u8g2gl_chart_type u8g2gl_chart_bar;

/**
 * @brief How a chart finds its lowest and highest value.
 *
 * @p smallest is the least there may be between the two, and @p from_zero the
 * kind's. @p lowest and @p highest arrive as the chart's range, and stay so if
 * there is no reading to go by.
 */
using u8g2gl_chart_scale_t = void (*)(const u8g2gl_series_base& series, int32_t smallest, bool from_zero,
                                      int32_t& lowest, int32_t& highest);

/** The chart's range, as it was set. */
constexpr u8g2gl_chart_scale_t u8g2gl_chart_scale_fixed = nullptr;

/**
 * @brief The nearest round values that hold every reading, for set_scale().
 *
 * Both are multiples of 1, 2 or 5 times a power of ten, or of @p smallest while
 * the readings are closer together than that. So the scale stays where it is
 * while the readings move between two of them. It depends on the readings
 * alone: the same ones are always drawn the same.
 *
 * @param series    The readings.
 * @param smallest  The least there may be between the two.
 * @param from_zero Whether zero has to be on the scale.
 * @param lowest    Set to the value at the bottom.
 * @param highest   Set to the value at the top.
 */
void u8g2gl_chart_scale_auto(const u8g2gl_series_base& series, int32_t smallest, bool from_zero, int32_t& lowest,
                             int32_t& highest);

/**
 * @brief What writes the scale's numbers. It sets the font, and takes the space
 *        it used off the left of @p area.
 */
using u8g2gl_chart_numbers_t = void (*)(U8G2& display, const u8g2gl_style& style, uint8_t decimals,
                                        u8g2gl_chart_area& area);

/**
 * @brief The highest value at the top left and the lowest at the bottom left.
 *        Only the highest, in a chart too low for both.
 * @param display  U8G2 display context to draw into, its draw colour set.
 * @param style    The chart's style, for its font.
 * @param decimals How many digits follow the decimal point.
 * @param area     The chart, made narrower by the numbers.
 */
void u8g2gl_chart_numbers(U8G2& display, const u8g2gl_style& style, uint8_t decimals, u8g2gl_chart_area& area);

/**
 * @brief Where one bar stands. The bars fill the width, so some are a pixel
 *        wider than others when it does not divide.
 * @param area  The chart.
 * @param index Which bar, from the left.
 * @param count How many there are.
 * @param gap   The space between two, in pixels.
 * @param x     Set to its left edge, on the display.
 * @return How wide it is, at least 1.
 */
int16_t u8g2gl_chart_bar_place(const u8g2gl_chart_area& area, uint16_t index, uint16_t count, uint8_t gap, int16_t& x);

/**
 * @brief A chart of one series.
 *
 * Starts with a range of 0 to 100 and no kind: set_type() chooses one, and until
 * then it draws no readings. A missing reading leaves a gap.
 */
class u8g2gl_chart : public u8g2gl_obj {
public:
    /** @brief A chart of nothing yet, on a scale of 0 to 100 (§13.7). */
    u8g2gl_chart();

    /**
     * @brief Set how the readings are drawn.
     * @param type u8g2gl_chart_line, u8g2gl_chart_trace or u8g2gl_chart_bar.
     */
    void set_type(const u8g2gl_chart_type& type);

    /** @brief Refused: a temporary kind would be gone before it was drawn. */
    void set_type(const u8g2gl_chart_type&& type) = delete;

    /**
     * @brief Draw the readings of a series, again whenever they change.
     *
     * Takes one binding-pool slot and one observer slot on @p series.
     *
     * @param series The series. Must outlive this chart.
     * @return false if @p series is null, no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()), or the pool or the series's observer
     *         capacity is exhausted; the chart then keeps what it had.
     */
    bool bind_series(u8g2gl_series_base* series);

    /**
     * @brief Set the scale's ends. Stores a pointer; copies nothing.
     * @param range The values at the bottom and the top, for a fixed scale. Its
     *              step is for an automatic one: the least there may be between
     *              the two. Must outlive this chart.
     */
    void set_range(const u8g2gl_range& range);

    /** @brief Refused: a temporary range would be gone before it was used. */
    void set_range(const u8g2gl_range&& range) = delete;

    /** @brief The range in use. */
    const u8g2gl_range& get_range() const { return *range_; }

    /**
     * @brief Set where the scale comes from.
     * @param scale u8g2gl_chart_scale_fixed or u8g2gl_chart_scale_auto.
     */
    void set_scale(u8g2gl_chart_scale_t scale);

    /**
     * @brief Write the scale's highest and lowest value at the left of the chart,
     *        in its style's font. Inline, so that only `true` links the writing.
     * @param show Whether to.
     */
    void set_show_range(bool show) { set_numbers(show ? &u8g2gl_chart_numbers : nullptr); }

    /**
     * @brief Set how many digits of those numbers follow a decimal point.
     * @param decimals 0 to 9; more than 9 is 9.
     */
    void set_decimals(uint8_t decimals);

    /**
     * @brief Set how many dotted lines cross the chart, evenly between its top
     *        and its bottom.
     * @param lines How many; 0 draws none.
     */
    void set_grid_lines(uint8_t lines);

    /**
     * @brief Set the space between two bars.
     * @param pixels In pixels.
     */
    void set_bar_gap(uint8_t pixels);

    /**
     * @brief Draw the chart, `padding` pixels inside its box.
     *
     * Focused, or styled `invert`, and not disabled, the box is filled and the
     * chart drawn in colour 0 (begin_inverted_box(), §12.2).
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

protected:
    /**
     * @brief All render() does, for a class that adds to it.
     * @param display U8G2 display context to draw into; its draw colour is left
     *                as the readings were drawn with.
     * @return Where the readings are. Its height is 0 when nothing was drawn.
     */
    u8g2gl_chart_area draw_chart(U8G2& display) const;

    /** @brief The series, or nullptr. */
    const u8g2gl_series_base* get_series() const { return series_; }

    /** @brief The kind, or nullptr. */
    const u8g2gl_chart_type* get_type() const { return type_; }

    /** @brief The space between two bars, in pixels. */
    uint8_t get_bar_gap() const { return bar_gap_; }

private:
    // u8g2gl_chart::set_numbers
    // Keeps what writes the numbers, or nullptr for none.
    void set_numbers(u8g2gl_chart_numbers_t numbers);

    /**
     * @brief Observer callback for bind_series(); the readings changed.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_readings_changed(void* binding);

    const u8g2gl_series_base* series_ = nullptr;             ///< What it draws; not owned
    const u8g2gl_chart_type* type_ = nullptr;                ///< How; in flash
    const u8g2gl_range* range_ = &u8g2gl_range_of<0, 100, 10>::value;  ///< In flash; not owned
    u8g2gl_chart_scale_t scale_ = u8g2gl_chart_scale_fixed;  ///< Finds the scale, or nullptr for range_
    u8g2gl_chart_numbers_t numbers_ = nullptr;               ///< Writes the numbers, or nullptr for none
    uint8_t decimals_ = 0;                                   ///< Digits after the numbers' point
    uint8_t grid_lines_ = 0;                                 ///< Dotted lines across it
    uint8_t bar_gap_ = 1;                                    ///< Pixels between two bars
};

#endif // U8G2GL_CHART_H
