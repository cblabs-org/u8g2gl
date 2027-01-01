/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/binding/u8g2gl_series.h
 * Purpose: A series is a list of readings that elements bind to as they bind to
 *          a single value: the newest ones, the oldest dropping off when it is
 *          full. It is the one exception to [D-8], and a narrow one. That
 *          decision keeps lists out of the subjects because an early design
 *          held a pointer into the application's memory and tied the subject to
 *          one widget's code. A series does neither: it owns its memory, copies
 *          each number in, and knows nothing of what draws it.
 *
 *          The logic is in a non-template base and the storage in the _n<>
 *          template, as in u8g2gl_subject.h, so a second series of any type
 *          adds storage and no code.
 *
 * Description: Whole-number readings of one of four types, held in a ring. The
 *              base derives from the int subject, privately. That is how it
 *              costs a firmware without one nothing: an element observes that
 *              int subject, so the runtime's binding code has no case for a
 *              series, which every firmware would carry. The int's own value is
 *              not wasted: it holds where the ring starts and how many readings
 *              there are, so every change to the ring is a change of value, and
 *              notifies by itself.
 *
 * Exported Classes:
 * - u8g2gl_series_base: The logic, whatever the type and length. What a
 *                       widget's bind function takes
 *     - add():        Add one reading, the oldest dropping off when full
 *     - clear():      Hold no readings
 *     - get():        One reading, the oldest first
 *     - get_count():  How many readings there are
 *     - get_start():  Where the oldest is in the series's memory
 *     - get_length(): How many there is room for
 *     - changes():    What to observe, for add_value_binding()
 * - u8g2gl_series_n<T, Length, N>: The storage, and set()
 *     - set():        Replace every reading
 *
 * Exported Types:
 * - u8g2gl_series_type_t: How each reading is stored
 * - u8g2gl_series_type_of<T>: The one a C++ type is stored as
 *
 * Exported Constants:
 * - U8G2GL_NO_READING:        A reading that is missing
 * - U8G2GL_SERIES_MAX_LENGTH: The longest a series may be
 */
#ifndef U8G2GL_SERIES_H
#define U8G2GL_SERIES_H

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_subject.h"

/**
 * A reading that is missing, as when a sensor failed: add() takes it and get()
 * gives it back. It is stored as the lowest value the series's type holds, so a
 * `uint8_t` series, which has none to spare, cannot hold one.
 */
constexpr int32_t U8G2GL_NO_READING = INT32_MIN;

/** The longest a series may be: its length shares 16 bits with its type. */
constexpr uint16_t U8G2GL_SERIES_MAX_LENGTH = 16383;

/** @brief How a series stores each reading. */
enum u8g2gl_series_type_t : uint8_t {
    U8G2GL_SERIES_INT8 = 0,  ///< -127 to 127, and missing
    U8G2GL_SERIES_UINT8,     ///< 0 to 255, never missing
    U8G2GL_SERIES_INT16,     ///< -32767 to 32767, and missing
    U8G2GL_SERIES_INT32,     ///< -2147483647 to 2147483647, and missing
};

/**
 * @brief A series of readings, whatever its type and length: what a widget binds
 *        to and reads.
 *
 * A widget's bind function keeps the pointer and observes changes():
 *
 * @code
 * bool wd_trace::bind_series(u8g2gl_series_base* series) {
 *     series_ = series;
 *     return series != nullptr &&
 *            add_value_binding(series->changes(), U8G2GL_SUBJECT_INT, &wd_trace::on_series);
 * }
 * @endcode
 *
 * @note Non-copyable and non-movable, as every subject is: it points into its
 *       own storage.
 */
class u8g2gl_series_base : private u8g2gl_subject_int_base {
public:
    /**
     * @brief Add one reading, the newest. When the series is full the oldest
     *        drops off.
     *
     * Observers are told every time, also when the reading equals the last: the
     * readings before it have moved.
     *
     * @param value The reading. One the type cannot hold is stored as the
     *              nearest it can. U8G2GL_NO_READING is a missing one, and does
     *              nothing on a `uint8_t` series.
     */
    void add(int32_t value);

    /** @brief Hold no readings. Observers are told if there were any. */
    void clear();

    /**
     * @brief One reading.
     * @param index 0 is the oldest, get_count() - 1 the newest.
     * @return The reading, or U8G2GL_NO_READING for a missing one and for an
     *         index past the newest.
     */
    int32_t get(uint16_t index) const;

    /** @brief How many readings there are, from 0 to get_length(). */
    uint16_t get_count() const;

    /**
     * @brief Where the oldest reading is in the series's memory, from 0.
     *
     * Each new reading goes in the place after the newest, and after the last
     * place comes the first. A reading keeps its place until it is
     * overwritten, which is what a chart needs to draw it in the same column.
     */
    uint16_t get_start() const;

    /** @brief How many readings there is room for. */
    uint16_t get_length() const { return length_and_type_ & U8G2GL_SERIES_MAX_LENGTH; }

    /**
     * @brief The int subject that changes whenever the readings do, for
     *        add_value_binding() with U8G2GL_SUBJECT_INT.
     *
     * Only for observing. Its value is the ring's own bookkeeping.
     */
    u8g2gl_subject_int_base* changes() { return this; }

protected:
    /**
     * @brief Used by u8g2gl_series_n, which owns what the pointers name.
     * @param values   Room for @p length readings of @p type.
     * @param length   2 to U8G2GL_SERIES_MAX_LENGTH.
     * @param type     What @p values points to.
     * @param slots    The observer slots.
     * @param capacity How many slots there are.
     */
    u8g2gl_series_base(void* values, uint16_t length, u8g2gl_series_type_t type, u8g2gl_observer* slots, uint8_t capacity)
        : u8g2gl_subject_int_base(slots, capacity),
          length_and_type_(static_cast<uint16_t>(length | (type << 14))),
          values_(values) {}

    /**
     * @brief Replace every reading with a copy of @p values.
     * @param values Readings of the series's own type, oldest first.
     * @param count  How many. Past the length, the last ones are kept.
     */
    void set_values(const void* values, size_t count);

private:
    // Before the pointer, so that it fills the int subject's two spare bytes.
    uint16_t length_and_type_;  ///< The length, and the type in the top two bits
    void* values_;              ///< The ring, `get_length()` readings long

    // u8g2gl_series_base::get_type
    // Which type values_ points to.
    u8g2gl_series_type_t get_type() const { return static_cast<u8g2gl_series_type_t>(length_and_type_ >> 14); }

    // u8g2gl_series_base::slot_of
    // Where in values_ the reading `index` places after the oldest is.
    size_t slot_of(uint32_t index) const;
};

/** @brief The type a C++ type is stored as. Only the four a series takes have one. */
template<typename T>
struct u8g2gl_series_type_of;
template<>
struct u8g2gl_series_type_of<int8_t> { static constexpr u8g2gl_series_type_t value = U8G2GL_SERIES_INT8; };
template<>
struct u8g2gl_series_type_of<uint8_t> { static constexpr u8g2gl_series_type_t value = U8G2GL_SERIES_UINT8; };
template<>
struct u8g2gl_series_type_of<int16_t> { static constexpr u8g2gl_series_type_t value = U8G2GL_SERIES_INT16; };
template<>
struct u8g2gl_series_type_of<int32_t> { static constexpr u8g2gl_series_type_t value = U8G2GL_SERIES_INT32; };

/**
 * @brief A series that owns its readings. It starts empty.
 *
 * @tparam T      `int8_t`, `uint8_t`, `int16_t` or `int32_t`.
 * @tparam Length How many readings it holds. One would be an ordinary int
 *                subject, and could not tell its observers of a second.
 * @tparam N      How many observers it has room for.
 */
template<typename T, uint16_t Length, uint8_t N = U8G2GL_DEFAULT_OBSERVERS>
class u8g2gl_series_n : public u8g2gl_series_base {
    static_assert(Length >= 2 && Length <= U8G2GL_SERIES_MAX_LENGTH, "a series holds from 2 to 16383 readings");

public:
    u8g2gl_series_n() : u8g2gl_series_base(readings_, Length, u8g2gl_series_type_of<T>::value, slots_, N) {}

    /**
     * @brief Replace every reading with a copy of an array, which can go at once.
     *
     * Observers are told if that changed anything. The array is copied as it is,
     * so the type's lowest value in it is a missing reading, except in a
     * `uint8_t` series.
     *
     * @param values The readings, oldest first; may be null when @p count is 0.
     * @param count  How many. Past the length, the last ones are kept; fewer
     *               than the length leaves the series holding just those.
     */
    void set(const T* values, size_t count) { set_values(values, count); }

private:
    // Not zeroed: a reading is never read before it is written, and zeroing
    // would add code to every firmware for memory that starts as zero anyway.
    T readings_[Length];
    u8g2gl_observer slots_[N] = {};
};

#endif // U8G2GL_SERIES_H
