/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/choice-options.ts
 * Purpose: The options of an element that chooses between several, a prop its
 *          manifest's `<choice>` names: how one text holds them, and the enum
 *          subject that supplies them when the author leaves them out.
 * Description: The options have a bar between them, `Off|Low|High`; `\|` is a
 *              bar in one and `\\` a backslash. The runtime reads the same text
 *              (src/core/u8g2gl_options.cpp), so the two must agree. Pure; no
 *              runtime dependencies.
 *
 * Exports:
 * - OPTION_MAX_BYTES:  The longest option the runtime draws whole
 * - splitOptions():    The options a text holds
 * - joinOptions():     The text that holds some options
 * - splitImages():     The image names an `images` value holds
 * - isValueName():     Whether a choice's value is written as a name
 * - boundEnum():       The enum subject an element's choice is bound to
 */

import { isEnumSubject, type SubjectDecl } from './globals.js';
import type { ChoiceDef } from './widget-manifest.js';

/** The longest option in UTF-8 bytes: `U8G2GL_OPTION_TEXT_SIZE` less its terminator. */
export const OPTION_MAX_BYTES = 63;

/**
 * @brief The options a text holds, with their escapes undone.
 *
 * @param text The text as written.
 * @return Each option in order; none for an empty text.
 */
export function splitOptions(text: string): string[] {
  if (text === '') return [];
  const options = [''];
  for (const [part] of text.matchAll(/\\[|\\]|[^]/gu)) {
    if (part === '|') options.push('');
    else options[options.length - 1] += part === '\\|' || part === '\\\\' ? part.slice(1) : part;
  }
  return options;
}

/**
 * @brief The text that holds some options, which {@link splitOptions} reads back.
 *
 * @param options Each option as it is drawn. A single empty option reads back
 *                as none, since an empty text has none.
 */
export function joinOptions(options: readonly string[]): string {
  return options.map((option) => option.replace(/[|\\]/g, '\\$&')).join('|');
}

/**
 * @brief The names an `images` value holds: `home|clock`. A name holds no bar,
 *        so there is nothing to escape.
 */
export function splitImages(text: string): string[] {
  return text === '' ? [] : text.split('|');
}

/**
 * @brief Whether a choice's value is written as an enum value's name rather
 *        than a number, a `#constant`, a `$prop` or an expression of them.
 */
export function isValueName(value: string): boolean {
  return /^\s*[A-Za-z_]\w*\s*$/.test(value);
}

/**
 * @brief The enum subject an element's choice is bound to.
 *
 * @param choice     The element's `<choice>`.
 * @param attributes Its attributes, with every `$prop` substituted.
 * @param subjects   The project's subjects.
 * @return The subject, or undefined when it is bound to none or to a plain int.
 */
export function boundEnum(
  choice: ChoiceDef,
  attributes: Readonly<Record<string, string | boolean | undefined>>,
  subjects: readonly SubjectDecl[],
): (SubjectDecl & { readonly values: readonly string[] }) | undefined {
  const subject = subjects.find((candidate) => candidate.name === attributes[choice.bind]);
  return subject !== undefined && isEnumSubject(subject) ? subject : undefined;
}
