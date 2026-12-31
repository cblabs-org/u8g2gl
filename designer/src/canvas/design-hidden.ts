/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/design-hidden.ts
 * Purpose: The elements the author has hidden in the designer (ui_spec §6):
 *          a view setting, so that elements layered on top of each other can
 *          be seen and clicked one at a time. It is deliberately not the
 *          device's `hidden`: it never touches the XML or anything exported
 *          (`element-marks.ts`).
 * Description: What the canvas leaves out is the *effective* set
 *              (`effectiveHidden()`): the hidden names and every element nested
 *              under one, from the Explorer's element tree. A row inside a
 *              hidden row is hidden by its parent, not by the author.
 *
 * Exports:
 * - DESIGN_HIDDEN_KEY:  Where this browser remembers the sets, before the project's name
 * - effectiveHidden():  The names hidden, with everything nested under them
 * - DesignHiddenModel:  The author's hidden names, per file
 *
 *     - hidden:           Every file's hidden names, observable
 *     - setHidden():      Hide or show one element
 *     - showAll():        Show every element of a file
 */

import { effectiveMarks, ElementMarks } from './element-marks';

/** Where this browser remembers the hidden names; the project's name follows. */
export const DESIGN_HIDDEN_KEY = 'u8g2gl.design-hidden:';

/** @brief The names a screen's canvas leaves out (`effectiveMarks()`). */
export const effectiveHidden = effectiveMarks;

/** The author's hidden elements, per file. Changing them is never an edit. */
export class DesignHiddenModel extends ElementMarks {
  /** Every file's hidden names, by project path. */
  readonly hidden = this.marked;

  constructor() {
    super(DESIGN_HIDDEN_KEY);
  }

  /** @brief Hides or shows one element of a file, and remembers it. */
  setHidden(file: string, name: string, hidden: boolean): void {
    this.mark(file, [name], hidden);
  }

  /** @brief Shows every element of a file. */
  showAll(file: string): void {
    this.unmarkAll(file);
  }
}
