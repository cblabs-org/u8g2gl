/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/binding/u8g2gl_series.cpp
 * Purpose: Implements a series once for every type and length, so that a design
 *          with several pays for the code of one.
 * Description: The ring is described by the int subject's own value: the slot of
 *              the oldest reading in the top 16 bits and the count in the low
 *              16. Storing a new description is what tells the observers, as
 *              any int subject's set() does.
 *
 * Implements:
 * File scope:
 * - width_shift(): A reading's size, as a power of two
 *
 * - u8g2gl_series_base:
 *     - add(), set_values(), clear(): Change the readings, and tell the observers
 *     - get(), get_count(), get_start(): Read them
 *     - slot_of():                    A reading's place in the ring
 */
#include "binding/u8g2gl_series.h"

#include <cstring>

// width_shift
// A reading's size in bytes, as the power of two to shift a count by.
static unsigned width_shift(u8g2gl_series_type_t type) {
    return type == U8G2GL_SERIES_INT32 ? 2 : type == U8G2GL_SERIES_INT16 ? 1 : 0;
}

uint16_t u8g2gl_series_base::get_count() const {
    return static_cast<uint16_t>(static_cast<uint32_t>(u8g2gl_subject_int_base::get()));
}

uint16_t u8g2gl_series_base::get_start() const {
    return static_cast<uint16_t>(static_cast<uint32_t>(u8g2gl_subject_int_base::get()) >> 16);
}

// u8g2gl_series_base::slot_of
// The ring's start is below the length and so is the index, so one subtraction
// is enough. A division is a library call on a Cortex-M0+.
size_t u8g2gl_series_base::slot_of(uint32_t index) const {
    const uint32_t slot = (static_cast<uint32_t>(u8g2gl_subject_int_base::get()) >> 16) + index;
    const uint32_t length = get_length();
    return slot >= length ? slot - length : slot;
}

int32_t u8g2gl_series_base::get(uint16_t index) const {
    if (index >= get_count()) {
        return U8G2GL_NO_READING;
    }
    const size_t slot = slot_of(index);
    const u8g2gl_series_type_t type = get_type();
    if (type == U8G2GL_SERIES_UINT8) {
        return static_cast<const uint8_t*>(values_)[slot];
    }
    if (type == U8G2GL_SERIES_INT32) {
        // Its lowest value is U8G2GL_NO_READING itself.
        return static_cast<const int32_t*>(values_)[slot];
    }
    const bool narrow = type == U8G2GL_SERIES_INT8;
    const int32_t value = narrow ? static_cast<const int8_t*>(values_)[slot] : static_cast<const int16_t*>(values_)[slot];
    return value == (narrow ? INT8_MIN : INT16_MIN) ? U8G2GL_NO_READING : value;
}

void u8g2gl_series_base::add(int32_t value) {
    // --- Step 1: Fit the reading to the type ---
    const u8g2gl_series_type_t type = get_type();
    if (type == U8G2GL_SERIES_UINT8) {
        if (value == U8G2GL_NO_READING) {
            return;
        }
        value = value < 0 ? 0 : value > UINT8_MAX ? UINT8_MAX : value;
    } else if (type != U8G2GL_SERIES_INT32) {
        // A real reading stops one above the lowest, which means missing.
        const int32_t highest = type == U8G2GL_SERIES_INT8 ? INT8_MAX : INT16_MAX;
        value = value == U8G2GL_NO_READING ? -highest - 1 : value < -highest ? -highest : value > highest ? highest : value;
    }

    // --- Step 2: Store it after the newest, which when full is over the oldest ---
    uint32_t count = get_count();
    const size_t slot = slot_of(count);
    if (type == U8G2GL_SERIES_INT32) {
        static_cast<int32_t*>(values_)[slot] = value;
    } else if (type == U8G2GL_SERIES_INT16) {
        static_cast<int16_t*>(values_)[slot] = static_cast<int16_t>(value);
    } else {
        // Both 8-bit types store the same byte; get() reads it back by type.
        static_cast<uint8_t*>(values_)[slot] = static_cast<uint8_t>(value);
    }

    // --- Step 3: Describe the ring again, which tells the observers ---
    uint32_t start = static_cast<uint32_t>(u8g2gl_subject_int_base::get()) >> 16;
    if (count < get_length()) {
        ++count;
    } else if (++start == get_length()) {
        start = 0;
    }
    u8g2gl_subject_int_base::set(static_cast<int32_t>((start << 16) | count));
}

void u8g2gl_series_base::clear() {
    // The description alone says there are none; the old readings are not read
    // again. An empty series is already 0, so clearing it tells nobody.
    u8g2gl_subject_int_base::set(0);
}

void u8g2gl_series_base::set_values(const void* values, size_t count) {
    // --- Step 1: Keep the last ones when there are too many ---
    const unsigned shift = width_shift(get_type());
    const uint8_t* from = static_cast<const uint8_t*>(values);
    const size_t length = get_length();
    if (count > length) {
        from += (count - length) << shift;
        count = length;
    }
    if (count == 0) {
        clear();
        return;
    }

    // --- Step 2: Change nothing, and tell nobody, if they are the same ---
    // A ring that has wrapped is not compared: it is laid out again, and its
    // observers draw the same frame once more.
    const bool same_layout = u8g2gl_subject_int_base::get() == static_cast<int32_t>(count);
    if (same_layout && std::memcmp(values_, from, count << shift) == 0) {
        return;
    }

    // --- Step 3: Copy, then tell the observers whether or not the layout moved ---
    std::memcpy(values_, from, count << shift);
    if (same_layout) {
        notify();
    } else {
        u8g2gl_subject_int_base::set(static_cast<int32_t>(count));
    }
}
