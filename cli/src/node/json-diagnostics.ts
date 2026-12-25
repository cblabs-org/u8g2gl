/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/json-diagnostics.ts
 * Purpose: Gives every command's `--json` output the same diagnostics, each
 *          with the address of its entry in the manual, so a script or an
 *          agent reading a failure can look it up without knowing how the
 *          address is made.
 * Description: `help` is added as the output is written rather than carried by
 *              Diagnostic, because it follows from the code alone: nothing that
 *              raises a problem has to know the manual exists.
 *
 * Exports:
 * - JsonDiagnostic:      A diagnostic as `--json` prints it
 * - jsonDiagnostics():   Diagnostics as `--json` prints them
 */

import type { Diagnostic } from '../core/schema/diagnostic.js';
import { helpUrl } from '../core/schema/problem-codes.js';

/** A diagnostic as `--json` prints it. */
export interface JsonDiagnostic extends Diagnostic {
  /** The address of the code's entry in the manual; absent for a code with none. */
  readonly help?: string;
}

/**
 * @brief Diagnostics as `--json` prints them: as they are, in the order given,
 *        each with `help` last when its code has an entry in the manual.
 *
 * @param diagnostics The diagnostics to print.
 */
export function jsonDiagnostics(diagnostics: readonly Diagnostic[]): JsonDiagnostic[] {
  return diagnostics.map((diagnostic) => {
    const help = helpUrl(diagnostic.code);
    return help === undefined ? { ...diagnostic } : { ...diagnostic, help };
  });
}
