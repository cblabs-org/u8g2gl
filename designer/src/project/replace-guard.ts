/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/project/replace-guard.ts
 * Purpose: Asks the author before Generate replaces a generated file they have
 *          edited (ui_spec §6), wherever the project is. The writer refuses
 *          such a file until it is named as it is now, so the question is
 *          asked of what is really there, and a file edited while the question
 *          was open is asked about again rather than lost.
 * Description: `replacing()` runs one Generate as often as it takes: refused
 *              for edited files, it asks; agreed to, it runs again, naming
 *              them. The writer decides each time, so nothing here has to
 *              know what is on the disk. The dialog
 *              (`ui/replace-dialog.tsx`) shows the open question.
 *
 * Exports:
 * - ReplaceQuestion: What the dialog shows, and how it answers
 * - namedAndCounted(): Which files the question names, and how it counts the rest
 * - ReplaceGuard:    The guard
 *
 *     - question:    The open question, for the dialog
 *     - replacing(): Run a Generate, asking before it replaces an edited file
 */

import type { EditedFile, StoppedToAsk } from '@u8g2gl/core/generator/write-plan.js';
import { Observable } from '../state/observable';

/** What the dialog shows, and how it answers. */
export interface ReplaceQuestion {
  /** The edited files, project-relative; at least one. */
  readonly files: readonly string[];
  /** Whether the author has just agreed, and a file was edited before it could be done. */
  readonly again: boolean;
  /** Answers it: true replaces the files, false writes nothing. */
  readonly answer: (replace: boolean) => void;
}

/** How many files are named before the rest are counted. */
const NAMED = 3;

/**
 * @brief Which edited files the question names, and how it counts the rest.
 *
 * @param files The edited files.
 * @return The files to name, and "and N more", empty when all are named.
 */
export function namedAndCounted(files: readonly string[]): { readonly named: readonly string[]; readonly more: string } {
  // Counting one file would take the room its name does.
  const named = files.length <= NAMED + 1 ? files : files.slice(0, NAMED);
  const rest = files.length - named.length;
  return { named, more: rest === 0 ? '' : `and ${rest} more` };
}

/** The guard on replacing generated files the author has edited. */
export class ReplaceGuard {
  /** The open question; undefined when none is. */
  readonly question = new Observable<ReplaceQuestion | undefined>(undefined);

  /**
   * @brief Runs a Generate, asking before it replaces an edited file.
   *
   * @param attempt One Generate, given the edited files it may replace. It must
   *                write nothing when it stops to ask.
   * @return What the last attempt gave, or undefined when the author said no.
   */
  async replacing<T extends object>(attempt: (agreed: readonly EditedFile[]) => Promise<T | StoppedToAsk>): Promise<T | undefined> {
    let agreed: readonly EditedFile[] = [];
    for (let again = false; ; again = true) {
      const result = await attempt(agreed);
      if (!('edited' in result)) return result;
      const files = result.edited.map(({ path }) => `${result.outputDir}/${path}`);
      if (!(await this.ask(files, again))) return undefined;
      agreed = result.edited;
    }
  }

  // ask
  // Opens the question and resolves with the author's answer. Generate runs one
  // at a time, so no other question can be open.
  private ask(files: readonly string[], again: boolean): Promise<boolean> {
    return new Promise((resolve) => {
      this.question.set({
        files,
        again,
        answer: (replace) => {
          this.question.set(undefined);
          resolve(replace);
        },
      });
    });
  }
}
