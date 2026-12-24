/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_format.cpp
 *
 * Purpose: Holds the runtime's integer formatter to snprintf(), which it
 *          replaced: the same characters for every value, minimum digit count
 *          and buffer size, so no drawn number can have changed.
 *
 * Description: Each check formats a value both ways into a guarded buffer and
 *              compares the text, the return value and the bytes past the
 *              buffer's end. Values are the edges of 32 bits and of this host's
 *              long, every power of ten and its neighbours, and a large
 *              repeatable random sample.
 */
#include <gtest/gtest.h>

#include "core/u8g2gl_format_private.h"

#include <climits>
#include <cstdio>
#include <cstring>
#include <random>
#include <vector>

namespace {

constexpr size_t kBuffer = 40;   // longer than any 64-bit value or tested padding
constexpr char kGuard = '\x7f';  // what every byte holds before a call

// expect_same
// Compares one call with the snprintf() it stands for, at one capacity.
//   capacity — bytes offered, at most kBuffer
//   expected — what snprintf() wrote into a buffer of that capacity
//   write    — callable (char*, size_t) -> size_t under test
template <typename Write>
void expect_same(size_t capacity, const char* expected, Write write) {
    char actual[kBuffer + 1];
    std::memset(actual, kGuard, sizeof(actual));
    const size_t length = write(actual, capacity);
    if (capacity == 0) {
        ASSERT_EQ(length, 0u);
    } else {
        ASSERT_STREQ(actual, expected) << "capacity " << capacity;
        ASSERT_EQ(length, std::strlen(expected));
    }
    for (size_t i = capacity; i < sizeof(actual); ++i) {
        ASSERT_EQ(actual[i], kGuard) << "wrote past a capacity of " << capacity;
    }
}

// check_signed / check_unsigned
// One value and minimum digit count, at one capacity.
void check_signed(long value, int min_digits, size_t capacity) {
    SCOPED_TRACE(value);
    char expected[kBuffer] = "";
    std::snprintf(expected, capacity, "%.*ld", min_digits, value);
    expect_same(capacity, expected, [&](char* out, size_t size) {
        return u8g2gl_format_signed(out, size, value, static_cast<uint8_t>(min_digits));
    });
}

void check_unsigned(unsigned long value, int min_digits, size_t capacity) {
    SCOPED_TRACE(value);
    char expected[kBuffer] = "";
    std::snprintf(expected, capacity, "%.*lu", min_digits, value);
    expect_same(capacity, expected, [&](char* out, size_t size) {
        return u8g2gl_format_unsigned(out, size, value, static_cast<uint8_t>(min_digits));
    });
}

// edge_values
// The values most likely to go wrong, as bit patterns read both ways.
std::vector<unsigned long> edge_values() {
    std::vector<unsigned long> values = {0,
                                         static_cast<unsigned long>(-1L),
                                         static_cast<unsigned long>(static_cast<long>(INT32_MIN)),
                                         INT32_MAX,
                                         UINT32_MAX,
                                         static_cast<unsigned long>(LONG_MIN),
                                         static_cast<unsigned long>(LONG_MAX),
                                         ULONG_MAX};
    for (unsigned long power = 10; power <= ULONG_MAX / 10; power *= 10) {
        for (unsigned long value : {power - 1, power, power + 1}) {
            values.push_back(value);
            values.push_back(0UL - value);
        }
    }
    return values;
}

}  // namespace

TEST(Format, EdgeValuesMatchSnprintfAtEveryCapacityAndDigitCount) {
    for (unsigned long bits : edge_values()) {
        for (int min_digits : {1, 2, 5, 12, 30}) {
            for (size_t capacity = 0; capacity <= kBuffer; ++capacity) {
                ASSERT_NO_FATAL_FAILURE(check_signed(static_cast<long>(bits), min_digits, capacity));
                ASSERT_NO_FATAL_FAILURE(check_unsigned(bits, min_digits, capacity));
            }
        }
    }
}

TEST(Format, ARandomSampleMatchesSnprintf) {
    std::mt19937_64 random(20261224);  // fixed seed: a failure repeats
    for (int i = 0; i < 200000; ++i) {
        // Shifted by a random amount, so short values are as common as long ones.
        const unsigned long wide = static_cast<unsigned long>(random() >> (random() % 64));
        const auto narrow = static_cast<uint32_t>(random());
        const size_t capacity = i % 2 == 0 ? kBuffer : random() % 14;
        ASSERT_NO_FATAL_FAILURE(check_signed(static_cast<long>(wide), 1, capacity));
        ASSERT_NO_FATAL_FAILURE(check_unsigned(wide, 1, capacity));
        ASSERT_NO_FATAL_FAILURE(check_signed(static_cast<int32_t>(narrow), 1, capacity));
        ASSERT_NO_FATAL_FAILURE(check_unsigned(narrow, 1, capacity));
    }
}

TEST(Format, EveryClockFieldAndPercentageMatchesSnprintf) {
    for (unsigned long value = 0; value <= 100; ++value) {
        ASSERT_NO_FATAL_FAILURE(check_unsigned(value, 2, 3));  // the clock's two-digit field
        ASSERT_NO_FATAL_FAILURE(check_unsigned(value, 1, 7));  // the bar's percentage
    }
}

TEST(Format, AMinimumOfZeroDigitsStillWritesOne) {
    char text[4];
    EXPECT_EQ(u8g2gl_format_unsigned(text, sizeof(text), 0, 0), 1u);
    EXPECT_STREQ(text, "0");
}
