/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/resolver/identifier-from-text.ts
 * Purpose: The one fix-up that turns free text the author did not write as an
 *          identifier — a file's name, a folder's name — into a name §13.4
 *          accepts. The designer names a `<bdf>` or an image after its file
 *          with it, and `u8g2gl init` names a project after its folder, so the
 *          two cannot disagree about what a valid name is made from.
 * Description: Lower-cases, turns every run of characters outside `[a-z0-9]`
 *              into one `_` (so no `__` survives), trims `_` from both ends,
 *              and puts the caller's stem in front where the result would still
 *              be refused: empty, starting with a digit, starting with one of
 *              §13.4's reserved prefixes, or a C++ keyword. It reads the same
 *              reserved list and keyword set mangling does (mangle.ts), so the
 *              fix-up and the rule it satisfies are one table.
 *
 * Exports:
 * - identifierFromText(): A §13.4-valid name made from free text and a stem
 */

import { CPP_KEYWORDS, RESERVED_IDENTIFIER_PREFIXES } from './mangle.js';

/**
 * @brief A §13.4-valid name made from free text.
 *
 * Deterministic and total: any input yields a name matching
 * `[a-z][a-z0-9_]*`, with no `__`, no reserved prefix, and not a C++ keyword —
 * provided `stem` is itself such a name. Uniqueness is the caller's concern.
 *
 * @param text Free text, e.g. a file's name without its extension or a folder's name.
 * @param stem What goes in front when the text alone would be refused, e.g.
 *             `font` (`6x10` → `font_6x10`); used alone when the text has no
 *             usable character at all. Must itself be a valid name.
 * @return E.g. `my_board` from `My Board`, `project_2024` from `2024`.
 */
export function identifierFromText(text: string, stem: string): string {
  // --- Step 1: The text, as identifier characters ---
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  // --- Step 2: Prefixed with the stem where the rule would refuse it as it is ---
  const needsStem =
    base === '' ||
    /^[0-9]/.test(base) ||
    CPP_KEYWORDS.has(base) ||
    RESERVED_IDENTIFIER_PREFIXES.some((prefix) => base.startsWith(prefix));
  if (!needsStem) return base;
  return base === '' ? stem : `${stem}_${base}`;
}
