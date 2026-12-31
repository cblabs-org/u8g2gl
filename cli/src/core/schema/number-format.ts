/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/number-format.ts
 * Purpose: The format an element writes its own number with, a prop its
 *          manifest marks `number_format`: which formats the runtime
 *          understands, and what one comes to. The runtime has a writer of its
 *          own for these (u8g2gl_spinbox.cpp) rather than snprintf(), so it
 *          takes less than a text binding's `bind_text_fmt` does.
 * Description: One `%d` or `%i` with a plus sign, zeros and a width if wanted,
 *              and otherwise text and `%%`. Pure; no runtime dependencies.
 *
 * Exports:
 * - numberFormatProblem(): What is wrong with a format, or undefined
 * - formatNumber():        The text the runtime draws for a value
 */

/** A `%` and what follows it up to its letter, `%%` included. */
const PART = /%(?:%|[^a-zA-Z%]*[a-zA-Z]?)/g;

/** What the runtime understands: its flags, its width, its letter. */
const CONVERSION = /^%([+0]*)(\d{0,2})[di]$/;

/**
 * @brief What is wrong with a number format, as the end of a sentence about it.
 *
 * @param format The format as written.
 * @return The problem and its fix, or undefined when the runtime can use it.
 */
export function numberFormatProblem(format: string): string | undefined {
  const conversions = (format.match(PART) ?? []).filter((part) => part !== '%%');
  const wrong = conversions.find((part) => !CONVERSION.test(part));
  if (wrong !== undefined) {
    return (
      `has '${wrong}', which is not understood here. Write %d for the number, with +, 0 and a width up to 99 before the ` +
      `d if you like, and %% for a percent sign.`
    );
  }
  if (conversions.length === 1) return undefined;
  return conversions.length === 0
    ? 'has no %d, so the number would never show. Put a %d where it goes.'
    : `has ${conversions.length} numbers (${conversions.join(', ')}), but there is one to show. Keep one, and write %% for a percent sign.`;
}

/**
 * @brief The text the runtime draws for a value.
 *
 * @param format   A format {@link numberFormatProblem} accepts.
 * @param decimals How many digits follow the point.
 * @param value    The whole number.
 */
export function formatNumber(format: string, decimals: number, value: number): string {
  return format.replace(PART, (part) => {
    const [, flags = '', width = ''] = CONVERSION.exec(part) ?? [];
    if (part === '%%') return '%';
    const digits = String(Math.abs(value)).padStart(decimals + 1, '0');
    const number = decimals === 0 ? digits : `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
    const sign = value < 0 ? '-' : flags.includes('+') ? '+' : '';
    return flags.includes('0')
      ? sign + number.padStart(Number(width) - sign.length, '0')
      : (sign + number).padStart(Number(width), ' ');
  });
}
