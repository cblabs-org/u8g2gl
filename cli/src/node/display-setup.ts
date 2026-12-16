/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/display-setup.ts
 * Purpose: How a display setup typed on the command line is resolved against
 *          the display catalogue, in one place, so `u8g2gl display` and
 *          `u8g2gl init --display` accept the same names and refuse an unknown
 *          one with the same near misses.
 * Description: An exact match on the catalogue's `setup`, or a
 *              U8G2GL_UNKNOWN_DISPLAY diagnostic whose suggestions are a
 *              page-mode setup's full-buffer twin, else the setups within the
 *              validator's edit distance.
 *
 * Exports:
 * - lookupSetup(): A setup's catalogue record, or the diagnostic refusing it
 */

import { CATALOGUE } from '../data/catalogue.js';
import pageModeMapData from '../data/page-mode-map.json' with { type: 'json' };
import { findClosest } from '../core/catalogue/edit-distance.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../core/schema/diagnostic.js';
import type { DisplayRecord } from '../core/schema/display-record.js';

/** The full-buffer equivalent of each page-mode setup, for a near miss. */
const PAGE_MODE_MAP: Readonly<Record<string, string>> = pageModeMapData as Record<string, string>;

/**
 * @brief A setup's catalogue record, or why there is none.
 *
 * @param setup The setup as typed, e.g. `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`.
 * @return `{ record }` for a catalogued setup; otherwise `{ diagnostic }`, a
 *         U8G2GL_UNKNOWN_DISPLAY error naming no file (the fault is in the
 *         command line), with the nearest catalogued names as suggestions.
 */
export function lookupSetup(setup: string): { readonly record: DisplayRecord } | { readonly diagnostic: Diagnostic } {
  const record = CATALOGUE.find((candidate) => candidate.setup === setup);
  if (record !== undefined) {
    return { record };
  }
  const fullBuffer = PAGE_MODE_MAP[setup];
  const suggestions = fullBuffer !== undefined ? [fullBuffer] : findClosest(setup, CATALOGUE.map((entry) => entry.setup));
  const why =
    fullBuffer !== undefined
      ? ` It is a page-mode setup; U8G2GL needs the full-buffer one, ${fullBuffer}.`
      : suggestions.length > 0
        ? ` Did you mean: ${suggestions.join(', ')}?`
        : " Search with 'u8g2gl find'.";
  return {
    diagnostic: {
      code: DIAGNOSTIC_CODES.UNKNOWN_DISPLAY,
      severity: 'error',
      file: '',
      line: 1,
      column: 1,
      message: `Unknown display setup '${setup}': not in the U8G2 display catalogue.${why}`,
      offendingText: setup,
      suggestions,
    },
  };
}
