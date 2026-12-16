/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/forms/globals-file.ts
 * Purpose: A project need not have a `globals.xml` (one `u8g2gl init` did not
 *          write, or one deleted), and before this every add to it — a font, a
 *          subject, a style — failed with an Output line, a dead end the
 *          author could only leave by writing XML by hand (ui_spec §6.4).
 *          This is where the file is created instead, the first time
 *          something is added to it, and the one place that says what a new
 *          one holds.
 * Description: A missing `globals.xml` reads as `EMPTY_GLOBALS`, so its form
 *              shows every section with nothing in it; opening it writes
 *              nothing. The first add writes `EMPTY_GLOBALS` to disk at once,
 *              as New screen… writes a screen (`ProjectDocuments.create`),
 *              and then lands the add on that document as one undo stop, as
 *              any form change does. Undoing it therefore leaves the file in
 *              place, empty of the entry; the file is not deleted.
 *
 *              The pure parts are here too, so the palette's insert can ask
 *              what `globals.xml` would read with a font added before it
 *              writes anything (`withBuiltinFont()`).
 *
 * Exports:
 * - GLOBALS_PATH:        The file's project path
 * - EMPTY_GLOBALS:       What a new globals.xml holds before its first entry
 * - globalsMissing():    Whether the project has no globals.xml
 * - globalsText():       globals.xml's current text, or EMPTY_GLOBALS while it is missing
 * - listOfKind():        The form list that holds items of a kind
 * - withBuiltinFont():   globals.xml's text with a `<builtin>` declared
 * - ensureGlobals():     Create globals.xml if it is missing
 */

import type { ProjectDocuments } from '../documents/project-documents';
import { formEdit } from './form-edits';
import { buildFormModel, type FormList, type FormNode } from './form-model';
import { applyEdits } from '@u8g2gl/core/cst/index.js';

/** The file's project path. */
export const GLOBALS_PATH = 'globals.xml';

/**
 * What a new `globals.xml` holds before its first entry: the root and nothing
 * else, in the house style `u8g2gl init` writes. The first add puts its
 * container (`<fonts>`, `<subjects>`) inside it.
 */
export const EMPTY_GLOBALS = '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n';

/** The documents a missing globals.xml is judged by. */
type DocumentsView = Pick<ProjectDocuments, 'files' | 'textOf'>;

/**
 * @brief Whether the project has no `globals.xml`: none listed and none held.
 *
 * @param documents The project's documents.
 */
export function globalsMissing(documents: DocumentsView): boolean {
  return !documents.files.get().includes(GLOBALS_PATH) && documents.textOf(GLOBALS_PATH) === undefined;
}

/**
 * @brief `globals.xml`'s current text, or `EMPTY_GLOBALS` while the project
 *        has none: what its form and an insert's check read.
 *
 * @param text The document's text, undefined when there is no document.
 */
export function globalsText(text: string | undefined): string {
  return text ?? EMPTY_GLOBALS;
}

/**
 * @brief The `globals.xml` form list that holds items of a kind, written or
 *        not (`font-builtin`: the fonts list).
 *
 * @param text   globals.xml's text.
 * @param itemKind A vocabulary id the list's kinds include.
 * @return The list, or undefined when the text cannot be read.
 */
export function listOfKind(text: string, itemKind: string): FormList | undefined {
  const reading = buildFormModel(GLOBALS_PATH, text);
  if (reading.kind !== 'form') return undefined;
  const lists: FormList[] = [];
  const visit = (node: FormNode): void => {
    lists.push(...node.lists);
    node.parts.forEach(visit);
    node.lists.forEach((list) => list.items.forEach(visit));
  };
  for (const section of reading.model.sections) {
    if (section.list !== undefined) lists.push(section.list);
    if (section.node !== undefined) visit(section.node);
  }
  return lists.find((list) => list.kinds.some((kind) => kind.id === itemKind));
}

/**
 * @brief `globals.xml`'s text with `<builtin name="…">` added, as the form's
 *        own add writes it.
 *
 * @param text globals.xml's text, undefined while the project has none.
 * @param name The U8G2 font.
 * @return The new text, or undefined when the text cannot take it (unreadable).
 */
export function withBuiltinFont(text: string | undefined, name: string): string | undefined {
  const current = globalsText(text);
  const list = listOfKind(current, 'font-builtin');
  if (list === undefined) return undefined;
  const result = formEdit(GLOBALS_PATH, current, { kind: 'add', list: list.key, itemKind: 'font-builtin', values: { name } });
  return result.refused !== undefined ? undefined : applyEdits(current, result.edits);
}

/**
 * @brief Creates `globals.xml` as `EMPTY_GLOBALS` if the project has none,
 *        written to disk at once and never over a file.
 *
 * @param documents The project's documents.
 * @return Whether the file is there now; a failure is logged by the documents.
 */
export async function ensureGlobals(documents: DocumentsView & Pick<ProjectDocuments, 'create'>): Promise<boolean> {
  if (!globalsMissing(documents)) return true;
  return (await documents.create(GLOBALS_PATH, EMPTY_GLOBALS)) === 'saved';
}
