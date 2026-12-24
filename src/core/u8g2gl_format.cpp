/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_format.cpp
 *
 * Purpose: Implements the integer formatter declared in
 *          u8g2gl_format_private.h. A file of its own, so that nothing here
 *          refers to snprintf(): replacing that is the reason it exists.
 *
 * Description: One routine writes a sign and a magnitude; the two public forms
 *              reduce their value to those.
 *
 * Implements:
 * - u8g2gl_format_signed():    Write a signed value in decimal
 * - u8g2gl_format_unsigned():  Write an unsigned value in decimal
 *
 * File scope:
 * - u8g2gl_format_magnitude(): Write a sign, leading zeros and digits, cut to fit
 */
#include "core/u8g2gl_format_private.h"

#include <limits>

// u8g2gl_format_magnitude
// Writes an optional minus sign, then the digits, stopping one short of the
// capacity to leave room for the terminator.
//   buffer, capacity — the caller's storage
//   magnitude        — the value without its sign
//   negative         — whether to write a minus sign first
//   min_digits       — fewest digits, padded with zeros
static size_t u8g2gl_format_magnitude(char* buffer, size_t capacity, unsigned long magnitude, bool negative,
                                      uint8_t min_digits) {
    if (capacity == 0) {
        return 0;
    }

    // --- Step 1: Take the digits, last one first ---
    // digits10 is what always fits in the type, one fewer than its longest value.
    char digits[std::numeric_limits<unsigned long>::digits10 + 1];
    uint8_t count = 0;
    do {
        digits[count++] = static_cast<char>('0' + magnitude % 10);
        magnitude /= 10;
    } while (magnitude != 0);

    // --- Step 2: Write them in reading order, as many as fit ---
    size_t length = 0;
    if (negative && length + 1 < capacity) {
        buffer[length++] = '-';
    }
    for (uint8_t left = count > min_digits ? count : min_digits; left > 0 && length + 1 < capacity; --left) {
        buffer[length++] = left > count ? '0' : digits[left - 1];
    }
    buffer[length] = '\0';
    return length;
}

// u8g2gl_format_signed
// Negates as unsigned: the lowest value has no positive counterpart, so
// negating it as signed would overflow.
size_t u8g2gl_format_signed(char* buffer, size_t capacity, long value, uint8_t min_digits) {
    const unsigned long bits = static_cast<unsigned long>(value);
    return u8g2gl_format_magnitude(buffer, capacity, value < 0 ? 0UL - bits : bits, value < 0, min_digits);
}

size_t u8g2gl_format_unsigned(char* buffer, size_t capacity, unsigned long value, uint8_t min_digits) {
    return u8g2gl_format_magnitude(buffer, capacity, value, false, min_digits);
}
