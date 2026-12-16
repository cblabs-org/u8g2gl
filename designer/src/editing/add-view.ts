/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/add-view.ts
 * Purpose: A screen with no `<view>` cannot be drawn or dropped on, and before
 *          this its only way out was the XML editor. This recognises that case
 *          from the validator's own diagnostic and writes the one-click fix,
 *          "Add `<view>`", which Problems and the canvas both offer
 *          (ui_spec §7.1).
 * Description: The case is a `U8G2GL_MISSING_REQUIRED` row on a screen file
 *              whose `<screen>` has no `<view>` child. The code is the
 *              validator's and is not changed or added to; the text is read
 *              so another missing-required fault on the same screen (its
 *              `name`, say) is not offered the fix. The fix inserts an empty
 *              `<view>` as the screen's last child, `<view>` and `</view>`
 *              on their own lines, through the CST's `insertElement`, as one
 *              edit: indented as its siblings are, else one step deeper than
 *              the screen, the step learnt from the document as every
 *              designer insert learns it.
 *
 * Exports:
 * - ADD_VIEW_LABEL:   The fix's label, as Problems and the canvas show it
 * - lacksView():      Whether a screen's text has a `<screen>` with no `<view>`
 * - isMissingView():  Whether a Problems row is that case
 * - addViewEdits():   The edit that adds the empty `<view>`
 */

import { insertElement, parseCst, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import { DIAGNOSTIC_CODES } from '@u8g2gl/core/schema/diagnostic.js';
import { classifyProjectFile } from '../project/project-model';

/** The fix's label, as Problems and the canvas show it. */
export const ADD_VIEW_LABEL = 'Add <view>';

// screenRoot
// The text's root when it is a closed `<screen>`, which an element can be
// inserted into; else undefined (not a screen, or not well-formed there).
//   text — a screen file's text
//   file — its path, for the parser's locations
function screenRoot(text: string, file: string): CstElement | undefined {
  const root = parseCst(text, file).cst.root;
  return root?.name === 'screen' ? root : undefined;
}

/**
 * @brief Whether a screen file's text has a `<screen>` root with no `<view>`
 *        child.
 *
 * @param text The file's current text.
 * @param file Its project path.
 */
export function lacksView(text: string, file: string): boolean {
  const root = screenRoot(text, file);
  return root !== undefined && !root.children.some((child) => child.kind === 'element' && child.name === 'view');
}

/**
 * @brief Whether a Problems row is a screen's missing `<view>`, which
 *        "Add `<view>`" fixes.
 *
 * @param row  The row's code and file.
 * @param text The file's current text; undefined when it is not a document.
 */
export function isMissingView(row: { readonly code: string; readonly file: string }, text: string | undefined): boolean {
  return row.code === DIAGNOSTIC_CODES.MISSING_REQUIRED && classifyProjectFile(row.file) === 'screen' && text !== undefined && lacksView(text, row.file);
}

/**
 * @brief The edit that adds an empty `<view>` as a screen's last child.
 *
 * @param text The screen file's current text.
 * @param file Its project path.
 * @return One edit, or none when the text already has a `<view>` or has no
 *         `<screen>` to put one in (so a stale click writes nothing).
 */
export function addViewEdits(text: string, file: string): TextEdit[] {
  if (!lacksView(text, file)) return [];
  const parsed = parseCst(text, file).cst;
  const root = parsed.root as CstElement;
  const index = root.children.filter((child) => child.kind === 'element').length;
  return insertElement(parsed, root, index, '<view>\n</view>');
}
