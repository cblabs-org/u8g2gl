/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/json-diagnostics.ts
 * Purpose: Gives every command's `--json` output the same diagnostics and the
 *          same shape of failure, so a script or an agent reads any command's
 *          problems with one piece of code. What is printed here is a promise
 *          (docs/reference/compatibility.md), so it holds only what is
 *          documented in docs/reference/cli.md.
 * Description: `help`, the address of a code's entry in the manual, is added as
 *              the output is written rather than carried by Diagnostic, because
 *              it follows from the code alone: nothing that raises a problem
 *              has to know the manual exists. A field with nothing to say is
 *              left out: the place of a problem that is in no file, and an
 *              empty list of suggestions. `offendingText` is left out too: it
 *              is how the terminal knows what to underline, and what it holds
 *              varies from one problem to the next.
 *
 * Exports:
 * - JsonDiagnostic:      A diagnostic as `--json` prints it
 * - jsonDiagnostics():   Diagnostics as `--json` prints them
 * - JsonFailure:         What every failure's object ends with
 * - jsonFailure():       A failure's object
 * - commandProblem():    A problem that is in no file
 */

import type { Diagnostic, Severity } from '../core/schema/diagnostic.js';
import { helpUrl } from '../core/schema/problem-codes.js';

/** A diagnostic as `--json` prints it. `file`, `line` and `column` are all there, or none is. */
export interface JsonDiagnostic {
  readonly code: string;
  readonly severity: Severity;
  /** The project's file with the problem; absent when it is in no file. */
  readonly file?: string;
  /** From 1. */
  readonly line?: number;
  /** From 1. */
  readonly column?: number;
  readonly message: string;
  /** What to write instead, nearest first; absent when there is nothing to offer. */
  readonly suggestions?: readonly string[];
  /** The address of the code's entry in the manual; absent for a code with none. */
  readonly help?: string;
}

/**
 * @brief Diagnostics as `--json` prints them, in the order given, each with
 *        `help` last when its code has an entry in the manual.
 *
 * @param diagnostics The diagnostics to print.
 */
export function jsonDiagnostics(diagnostics: readonly Diagnostic[]): JsonDiagnostic[] {
  return diagnostics.map(({ code, severity, file, line, column, message, suggestions }) => {
    const help = helpUrl(code);
    return {
      code,
      severity,
      ...(file === '' ? {} : { file, line, column }),
      message,
      ...(suggestions === undefined || suggestions.length === 0 ? {} : { suggestions }),
      ...(help === undefined ? {} : { help }),
    };
  });
}

/** What the object of a command that failed ends with, whichever command it is. */
export interface JsonFailure {
  readonly diagnostics: readonly JsonDiagnostic[];
  readonly errors: number;
  readonly warnings: number;
}

/**
 * @brief The object a command that failed prints under `--json`.
 *
 * @param diagnostics What went wrong; at least one error.
 * @param answer      The command's own fields that still say something, which come first.
 */
export function jsonFailure<T extends object>(diagnostics: readonly Diagnostic[], answer: T): T & JsonFailure;
export function jsonFailure(diagnostics: readonly Diagnostic[]): JsonFailure;
export function jsonFailure(diagnostics: readonly Diagnostic[], answer: object = {}): JsonFailure {
  const count = (severity: Severity): number => diagnostics.filter((diagnostic) => diagnostic.severity === severity).length;
  return { ...answer, diagnostics: jsonDiagnostics(diagnostics), errors: count('error'), warnings: count('warning') };
}

/**
 * @brief An error that is in no file: the command line, the machine or this copy
 *        of u8g2gl is at fault, not a project.
 *
 * @param code    Its code, from `problem-codes.ts` or `diagnostic.ts`.
 * @param message What is wrong, and what to do.
 */
export function commandProblem(code: string, message: string): Diagnostic {
  // An empty path is how a Diagnostic says it is in no file; `--json` leaves the place out.
  return { code, severity: 'error', file: '', line: 1, column: 1, message };
}
