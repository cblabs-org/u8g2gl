/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/fingerprint.ts
 * Purpose: How a generated file is known to have been edited since it was
 *          generated, so that Generate can ask before replacing work somebody
 *          typed into one, and need not ask when there is none. Each generated
 *          file carries a fingerprint of its own content; a file that no longer
 *          matches its own has been changed by something other than U8G2GL.
 * Description: One line, after the stamp of a C++ unit and after the marker of
 *              a JSON file, over everything else in the file. Line endings do
 *              not count, because git may turn LF into CRLF in a checkout.
 *              It is there to notice an edit, not to resist one that means to
 *              go unnoticed: anybody can work out the value. A file from a
 *              version before fingerprints has none, and nothing can be said
 *              of it.
 *
 * Exports:
 * - GENERATED_JSON_FINGERPRINT_KEY: The key a generated JSON file carries it under
 * - stampFingerprint(): Put a generated file's fingerprint in it
 * - isEdited():         Whether a file no longer matches its fingerprint
 * - sameButForFingerprint(): Whether two files say the same
 */

import { contentVersion } from '../project-fs/content-version.js';
import { GENERATED_JSON_MARKER_KEY, GENERATED_JSON_MARKER_VALUE, GENERATED_MARKER } from './header.js';

/** The key a generated JSON file carries its fingerprint under, beside its marker. */
export const GENERATED_JSON_FINGERPRINT_KEY = 'u8g2gl_fingerprint';

/** What the line of a C++ unit starts with. */
const COMMENT = '// fingerprint: ';

/** The fingerprint's whole line in either language, its value captured whatever it is. */
const FINGERPRINT_LINE = new RegExp(`^(?:${COMMENT}(.*)|[ \\t]*"${GENERATED_JSON_FINGERPRINT_KEY}": "(.*)",?)$\\n?`, 'm');

/** The last line of a C++ unit's stamp (`formatHeaderStamp`), which the fingerprint follows. */
const STAMP_END = /^\/\/ target: .*\n/m;

/** The marker's line in a JSON file, its indent captured. */
const JSON_MARKER_LINE = new RegExp(`^([ \\t]*)"${GENERATED_JSON_MARKER_KEY}": "${GENERATED_JSON_MARKER_VALUE}",\\n`, 'm');

// split
// A file as LF text without its fingerprint's line, and what that line says;
// `stated` is undefined for a file with none.
function split(text: string): { readonly body: string; readonly stated: string | undefined } {
  const lines = text.replace(/\r\n?/g, '\n');
  const found = FINGERPRINT_LINE.exec(lines);
  if (found === null) return { body: lines, stated: undefined };
  return { body: lines.slice(0, found.index) + lines.slice(found.index + found[0].length), stated: found[1] ?? found[2] };
}

// fingerprintOf
// The fingerprint of a body split() gave. Generated files are committed, so a
// change to contentVersion() would make every one of them look edited.
function fingerprintOf(body: string): string {
  return contentVersion(new TextEncoder().encode(body));
}

/**
 * @brief A generated file with its fingerprint in it.
 *
 * @param content The finished file, stamped or marked, with no fingerprint yet.
 * @return The same text with one line more.
 * @throws Error for text with no stamp or marker to put it after: only an
 *         emitter calls this, so that is a programmer error.
 */
export function stampFingerprint(content: string): string {
  const isCpp = content.startsWith(GENERATED_MARKER);
  const after = (isCpp ? STAMP_END : JSON_MARKER_LINE).exec(content);
  if (after === null) throw new Error('Only a generated file with its stamp or marker can be given a fingerprint.');
  const value = fingerprintOf(split(content).body);
  const line = isCpp ? `${COMMENT}${value}\n` : `${after[1] ?? ''}"${GENERATED_JSON_FINGERPRINT_KEY}": "${value}",\n`;
  const at = after.index + after[0].length;
  return content.slice(0, at) + line + content.slice(at);
}

/**
 * @brief Whether a file has been changed since U8G2GL generated it.
 *
 * @param text The file's text, with any line endings.
 * @return False also for a file with no fingerprint: one from an earlier
 *         version, or not U8G2GL's.
 */
export function isEdited(text: string): boolean {
  const { body, stated } = split(text);
  return stated !== undefined && stated !== fingerprintOf(body);
}

/** @brief Whether two files say the same, line endings and fingerprints apart. */
export function sameButForFingerprint(a: string, b: string): boolean {
  return split(a).body === split(b).body;
}
