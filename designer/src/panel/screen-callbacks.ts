/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/screen-callbacks.ts
 * Purpose: The functions a screen names for opening and closing (§12.4), as
 *          the property panel edits them.
 * Description: `screenCallbacksOf()` reads `on_open` and `on_close` from a
 *              screen's root element, one row for each whether written or not.
 *              `screenCallbackEdits()` turns a name into CST edits: an empty
 *              one removes the attribute. Pure, as the focus ring's module is.
 *
 * Exports:
 * - ScreenCallbackRow:     One moment's function, as written
 * - screenCallbacksOf():   Read a screen's two
 * - screenCallbackEdits(): The text edits one change makes
 */

import { insertAttribute, parseCst, removeAttribute, replaceAttributeValue, type CstDocument, type TextEdit } from '@u8g2gl/core/cst/index.js';
import { SCREEN_CALLBACK_ATTRIBUTES, type ScreenMoment } from '@u8g2gl/core/schema/screen.js';

/** One moment's function. */
export interface ScreenCallbackRow {
  readonly attribute: string;
  readonly when: ScreenMoment;
  /** The function's name; empty when none is written. */
  readonly name: string;
  /** The attribute in the text, half-open, or undefined: what its problems are found by. */
  readonly range: { readonly start: number; readonly end: number } | undefined;
}

/**
 * @brief A screen's functions, opening first.
 *
 * @param cst The screen's document.
 */
export function screenCallbacksOf(cst: CstDocument): readonly ScreenCallbackRow[] {
  return SCREEN_CALLBACK_ATTRIBUTES.map(({ attribute, when }) => {
    const written = cst.root?.attributes.find((candidate) => candidate.name === attribute);
    return { attribute, when, name: written?.value ?? '', range: written === undefined ? undefined : { start: written.start, end: written.end } };
  });
}

/**
 * @brief The edits that give a screen one function, or take it away.
 *
 * @param text      The screen's text.
 * @param file      Its path, for the parser.
 * @param attribute `on_open` or `on_close`.
 * @param name      The function's name; empty for none.
 * @return No edits when nothing would change, or the text has no root.
 */
export function screenCallbackEdits(text: string, file: string, attribute: string, name: string): readonly TextEdit[] {
  const { cst } = parseCst(text, file);
  if (cst.root === undefined) return [];
  const written = cst.root.attributes.find((candidate) => candidate.name === attribute);
  if (written === undefined) return name === '' ? [] : insertAttribute(cst, cst.root, attribute, name);
  return name === '' ? removeAttribute(cst, written) : replaceAttributeValue(written, name);
}
