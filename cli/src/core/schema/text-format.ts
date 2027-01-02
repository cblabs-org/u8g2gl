/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/text-format.ts
 * Purpose: The format a bound number is written as text with, the attribute a
 *          `<bind>` declares as its `fmt` (`bind_text_fmt`): what is wrong with
 *          one, in the same words wherever it is checked. The validator reports
 *          it at build time and the designer as it is typed (design_spec §8.4).
 * Description: The runtime passes a format to `snprintf()` with one `int`, so a
 *              format holds exactly one conversion of an int, and otherwise
 *              text and `%%`. Pure; no runtime dependencies.
 *
 * Exports:
 * - FormattedSubject:    The subject a format writes, as a message names it
 * - textFormatProblem(): What is wrong with a format, or undefined
 */

/** The subject a format writes the value of. */
export interface FormattedSubject {
  readonly name: string;
  readonly type: string;
}

/**
 * One `%…` of a format, whole, so a message can quote what was written: `%%`,
 * any conversion with its flags, width, precision and length, or a `%` that
 * starts none.
 */
const FORMAT_PART = /%[-+0 #]*(?:\d+|\*)?(?:\.(?:\d+|\*)?)?(?:hh?|ll?|[jztL])?[a-zA-Z%]?/g;

/** A conversion the runtime can make: it passes `snprintf()` one `int`, and nothing else. */
const INT_CONVERSION = /^%[-+0 #]*\d*(?:\.\d*)?[diuxX]$/;

/**
 * @brief What is wrong with a format, checked against the one int it is given.
 *
 * Anything but exactly one conversion that takes an int has `snprintf()` read
 * an argument that was never passed. The first thing wrong is reported.
 *
 * @param attribute The attribute that holds the format, for the message.
 * @param format    The format as written.
 * @param subject   The subject it writes, which is not a string one: those
 *                  take no format at all.
 * @return The problem and its fix, or undefined when the runtime can use it.
 */
export function textFormatProblem(attribute: string, format: string, subject: FormattedSubject): string | undefined {
  // --- Step 1: Each part is %% or a conversion of an int ---
  const conversions = (format.match(FORMAT_PART) ?? []).filter((part) => part !== '%%');
  const wrong = conversions.find((part) => !INT_CONVERSION.test(part));
  if (wrong?.endsWith('s')) {
    return `Format specifier '${wrong}' in '${attribute}' expects string, but subject '${subject.name}' has type '${subject.type}'.`;
  }
  if (wrong !== undefined) {
    return (
      `'${wrong}' in '${attribute}' does not format subject '${subject.name}' (${subject.type}). Use one of %d, %i, %u, ` +
      `%x or %X, with flags, a width or a precision if you like, and %% for a percent sign.`
    );
  }

  // --- Step 2: Exactly one of them ---
  if (conversions.length === 1) return undefined;
  return conversions.length === 0
    ? `'${attribute}' has no conversion, so the value of subject '${subject.name}' would never show. Put a %d where it goes.`
    : `'${attribute}' has ${conversions.length} conversions (${conversions.join(', ')}), but a binding has one value to ` +
        `show. Keep one, and write %% for a percent sign.`;
}
