/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/problem-help.ts
 * Purpose: Where a Problems row's "Learn more" goes and what it is called, so
 *          the words and the rule for having a link are tested without a
 *          browser (ui_spec §13).
 * Description: The address is core's `helpUrl()`, the one the terminal and
 *              `--json` give. The accessible name starts with the words on
 *              screen, then says which problem, because a list of links that
 *              all read "Learn more" tells a screen reader nothing.
 *
 * Exports:
 * - LEARN_MORE_LABEL:  The link's words on screen
 * - ProblemHelp:       A row's link
 * - problemHelp():     The link for a row, or undefined for a code with no entry
 */

import { helpUrl } from '@u8g2gl/core/schema/problem-codes.js';
import type { ProblemRow } from '../pipeline/diagnostics';

/** The link's words on screen. */
export const LEARN_MORE_LABEL = 'Learn more';

/** A row's link to the manual. */
export interface ProblemHelp {
  /** The address of the code's entry in the manual. */
  readonly href: string;
  /** The link's accessible name: which problem it explains. */
  readonly name: string;
}

/**
 * @brief The manual link for a Problems row.
 *
 * @param row The row's code and place.
 * @return The link, or undefined for a code the manual has no entry for.
 */
export function problemHelp(row: Pick<ProblemRow, 'code' | 'file' | 'line' | 'column'>): ProblemHelp | undefined {
  const href = helpUrl(row.code);
  return href === undefined ? undefined : { href, name: `${LEARN_MORE_LABEL} about ${row.code} at ${row.file}:${row.line}:${row.column}` };
}
