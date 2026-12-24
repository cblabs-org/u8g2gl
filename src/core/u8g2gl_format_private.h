/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_format_private.h
 *
 * Purpose: Writes a whole number as text without snprintf(), which costs about
 *          1.3 KB of flash on a board whose framework does not already link it.
 *          Most screens only ever show plain integers: a bound value, a clock's
 *          digits, a percentage. They all come here, so snprintf() is linked
 *          only by firmware that uses a printf format.
 *
 *          Not public API: the umbrella header never includes it, and nothing
 *          outside src/ may.
 *
 * Description: One decimal formatter, for signed and unsigned values, with an
 *              optional minimum digit count.
 *
 * Exported Functions:
 * - u8g2gl_format_signed():   Write a signed value in decimal
 * - u8g2gl_format_unsigned(): Write an unsigned value in decimal
 */
#ifndef U8G2GL_FORMAT_PRIVATE_H
#define U8G2GL_FORMAT_PRIVATE_H

#include <cstddef>
#include <cstdint>

/**
 * @brief Library-internal: write @p value in decimal, as snprintf()'s "%ld".
 *
 * The result always ends in a null, and is cut to fit, unless @p capacity is 0,
 * when nothing is written. `long` is 32 bits on every supported board and 64 on
 * most hosts, so no value is narrowed on either.
 *
 * @param buffer     Where to write. May be nullptr only when @p capacity is 0.
 * @param capacity   Bytes at @p buffer, the terminator included.
 * @param value      The value to write.
 * @param min_digits Fewest digits to write, padded with leading zeros. A minus
 *                   sign is not counted, as with "%.*ld". 0 means 1.
 * @return Characters written, without the terminator: what fitted, where
 *         snprintf() returns what it wanted.
 */
size_t u8g2gl_format_signed(char* buffer, size_t capacity, long value, uint8_t min_digits = 1);

/** @brief Library-internal: as u8g2gl_format_signed(), for an unsigned value ("%lu"). */
size_t u8g2gl_format_unsigned(char* buffer, size_t capacity, unsigned long value, uint8_t min_digits = 1);

#endif // U8G2GL_FORMAT_PRIVATE_H
