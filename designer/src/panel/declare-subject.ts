/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/declare-subject.ts
 * Purpose: The pure half of *Declare a subject…* ([FD-5], ui_flows §3.3): a
 *          binding control on a project with no compatible subject used to be
 *          an empty dropdown, a dead end that left the author to find out
 *          that subjects exist, that they live in globals.xml, and how one is
 *          written. The panel now declares one inline; this module works out
 *          everything it offers and writes, on text, so every rule is tested
 *          without a browser.
 * Description: - The **name** is suggested from the element and the field
 *                (`label_1` and `bind_text` give `label_1_text`), made to pass
 *                §13.4's rule and to be free among the names globals.xml
 *                declares.
 *              - The **types** offered are the ones the binding accepts, read
 *                from the project-file vocabulary's subject kinds (data, never
 *                a list here); a `subject` prop that names no type accepts
 *                them all. An enum subject is never offered: it needs its
 *                values, which this form does not ask for, and an int binding
 *                is served by an int subject.
 *              - A string's **`max_len`** defaults to the schema's default,
 *                with its RAM cost in the `globals.xml` form's words.
 *              - A declaration is **refused**, naming why, before anything is
 *                written: a name §13.4 forbids (`checkNameRule()`, the
 *                validator's own), a name globals.xml already declares, a
 *                type the binding does not take, or a `max_len` that is not a
 *                whole number of at least 1.
 *              - The **text** written is the `globals.xml` form's own add
 *                (`formEdit`), so a declaration lands exactly as *+ String
 *                subject* and a typed name would, in a new `<subjects>` if
 *                there is none, and on `EMPTY_GLOBALS` when the file is
 *                missing.
 *              Writing it, and binding the field, is `declareSubject()` in
 *              `forms/form-controller.ts`: two edits in two documents, each
 *              undone in its own (ui_spec §14, owner decision Q3a).
 *
 * Exports:
 * - SubjectDeclaration:     What the author asked for: name, type and max_len
 * - DeclarationCheck:       The declaration's subject attributes, or why not
 * - declarableTypes():      The subject types a binding's declaration may take
 * - declaredNames():        Every name globals.xml declares, with its kind
 * - suggestSubjectName():   A free, valid name from the element and the field
 * - stringCostText():       What a string's max_len costs, in words
 * - seriesCostText():       What a series's readings cost, in words
 * - SERIES_SEED:            The type and length a new series is offered
 * - checkDeclaration():     The declaration checked, before anything is written
 * - withSubject():          globals.xml's text with the subject declared
 * - subjectListOf():        The form list and kind a subject of a type is added as
 */

import { applyEdits, parseCst, type CstElement } from '@u8g2gl/core/cst/index.js';
import { SERIES_MAX_LENGTH, SERIES_MIN_LENGTH, seriesStorage } from '@u8g2gl/core/schema/globals.js';
import { MAX_STRING_LEN_DEFAULT, vocabularyChildren, vocabularyElement } from '@u8g2gl/core/schema/project-vocabulary.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';
import { formEdit } from '../forms/form-edits';
import { GLOBALS_PATH, globalsText, listOfKind } from '../forms/globals-file';

/** What the author asked for. */
export interface SubjectDeclaration {
  readonly name: string;
  /** A subject tag: `int`, `string`, `bool`, `time` or `series`. */
  readonly type: string;
  /** A string's `max_len`, as typed; ignored for any other type. */
  readonly maxLen: string;
  /** How a series stores each reading; ignored for any other type, as `length` is. */
  readonly readingType?: string;
  /** How many readings it holds, as typed. */
  readonly length?: string;
}

/** The attributes the declaration writes, or why it is refused. */
export type DeclarationCheck =
  | { readonly ok: true; readonly name: string; readonly type: string; readonly values: Readonly<Record<string, string>> }
  | { readonly ok: false; readonly reason: string };

/** The vocabulary id of the enum subject, which is never offered. */
const ENUM_SUBJECT = 'subject-enum';

/** The vocabulary id of a subject kind. */
const subjectKind = (type: string): string => `subject-${type}`;

// seedOf
// What a new series's attribute starts as, from the vocabulary.
const seedOf = (attribute: string): string =>
  vocabularyElement(subjectKind('series'))?.attributes.find((known) => known.name === attribute)?.seed ?? '';

/** The type and length a new series is offered, as the globals.xml form writes them. */
export const SERIES_SEED = { readingType: seedOf('type'), length: seedOf('length') } as const;

/**
 * @brief The subject types a binding's declaration may take: those it
 *        accepts, in its own order, that the vocabulary declares as subject
 *        kinds, the enum left out.
 *
 * @param accepted The binding's subject types (`FieldSpec.subjectTypes`);
 *                 empty for a `subject` prop that names none, which takes any.
 */
export function declarableTypes(accepted: readonly string[]): readonly string[] {
  const kinds = vocabularyChildren('subjects')
    .filter((kind) => kind.id !== ENUM_SUBJECT)
    .map((kind) => kind.tag);
  return accepted.length === 0 ? kinds : accepted.filter((type) => kinds.includes(type));
}

/**
 * @brief Every name globals.xml declares — subjects, fonts, images, styles
 *        and constants — with the tag that declares it.
 *
 * @param text globals.xml's text, undefined while the project has none.
 * @return Name → tag; empty for no file or a file with no root.
 */
export function declaredNames(text: string | undefined): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const root = text === undefined ? undefined : parseCst(text, GLOBALS_PATH).cst.root;
  const visit = (element: CstElement): void => {
    for (const child of element.children) {
      if (child.kind !== 'element') continue;
      const name = child.attributes.find((attribute) => attribute.name === 'name')?.value;
      if (name !== undefined && name !== '' && !names.has(name)) names.set(name, child.name);
      visit(child);
    }
  };
  if (root !== undefined) visit(root);
  return names;
}

/**
 * @brief A name for the new subject: the element's name and the field's,
 *        `bind_` dropped (`label_1` and `bind_text` give `label_1_text`),
 *        lower-cased with other characters made `_`, prefixed `subject_`
 *        where §13.4 would refuse it, and numbered `_2`, `_3`… past any name
 *        globals.xml declares.
 *
 * @param element The selected element's name; undefined for several, or none.
 * @param field   The field's attribute (`bind_text`, a prop's name).
 * @param taken   The names globals.xml declares (`declaredNames()`).
 */
export function suggestSubjectName(element: string | undefined, field: string, taken: ReadonlyMap<string, string>): string {
  // --- Step 1: element + field, as an identifier ---
  const stem = field.replace(/^bind_/, '');
  const raw = [element, stem].filter((part): part is string => part !== undefined && part !== '').join('_');
  let base = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  if (base === '' || checkNameRule(base, undefined, 'subject') !== undefined) base = `subject_${base}`.replace(/_$/, '');

  // --- Step 2: Free among the declared names ---
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}_${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * @brief What a string's `max_len` costs, in the `globals.xml` form's words:
 *        `max_len` bytes and the terminator, in RAM (§8.2).
 *
 * @param maxLen The `max_len` as typed.
 * @return `"33 bytes of RAM: max_len bytes and the terminator"`, or
 *         undefined for a value that is not a count.
 */
export function stringCostText(maxLen: string): string | undefined {
  const count = maxLenCount(maxLen);
  return count === undefined ? undefined : `${count + 1} bytes of RAM: max_len bytes and the terminator`;
}

/**
 * @brief What a series's readings cost, in RAM (§8.1).
 *
 * @param readingType Its `type`.
 * @param length      Its `length`, as typed.
 * @return `"128 bytes of RAM: 64 readings of 2 bytes"`, or undefined for a type
 *         or length no series has.
 */
export function seriesCostText(readingType: string | undefined, length: string | undefined): string | undefined {
  const count = maxLenCount(length ?? '');
  if (count === undefined || count < SERIES_MIN_LENGTH || count > SERIES_MAX_LENGTH) return undefined;
  const storage = seriesStorage({ name: '', type: 'series', readingType: readingType ?? '', length: count });
  if (storage === undefined) return undefined;
  return `${count * storage.bytes} bytes of RAM: ${count} readings of ${storage.bytes} byte${storage.bytes === 1 ? '' : 's'}`;
}

/**
 * @brief The declaration checked before anything is written.
 *
 * @param declaration What the author asked for.
 * @param accepted    The types the binding takes (`declarableTypes()`).
 * @param taken       The names globals.xml declares (`declaredNames()`).
 */
export function checkDeclaration(declaration: SubjectDeclaration, accepted: readonly string[], taken: ReadonlyMap<string, string>): DeclarationCheck {
  // --- Step 1: The name: §13.4's rule, free in globals.xml ---
  const name = declaration.name.trim();
  if (name === '') return { ok: false, reason: 'A subject needs a name.' };
  const invalid = checkNameRule(name, undefined, 'subject');
  if (invalid !== undefined) return { ok: false, reason: invalid.message };
  const holder = taken.get(name);
  if (holder !== undefined) return { ok: false, reason: `globals.xml already declares '${name}' (a <${holder}>).` };

  // --- Step 2: A type the binding takes ---
  if (!accepted.includes(declaration.type)) return { ok: false, reason: `This binding does not take a ${declaration.type} subject.` };

  // --- Step 3: A series's type and length, always written ---
  if (declaration.type === 'series') {
    const { readingType = '', length = '' } = declaration;
    if (seriesCostText(readingType, length) === undefined) {
      return { ok: false, reason: `length must be a whole number of readings from ${SERIES_MIN_LENGTH} to ${SERIES_MAX_LENGTH}.` };
    }
    return { ok: true, name, type: 'series', values: { name, type: readingType, length: length.trim() } };
  }

  // --- Step 4: A string's capacity, written only when not the default ---
  if (declaration.type !== 'string') return { ok: true, name, type: declaration.type, values: { name } };
  const count = maxLenCount(declaration.maxLen);
  if (count === undefined || count < 1) return { ok: false, reason: 'max_len must be a whole number of bytes, at least 1.' };
  const maxLen = String(count);
  return { ok: true, name, type: 'string', values: maxLen === MAX_STRING_LEN_DEFAULT ? { name } : { name, max_len: maxLen } };
}

/**
 * @brief globals.xml's text with the subject declared, as the form's own add
 *        writes it: appended to `<subjects>`, which is added if there is none.
 *
 * @param text  globals.xml's text, undefined while the project has none.
 * @param check A declaration `checkDeclaration()` accepted.
 * @return The new text, or undefined when the text cannot take it (unreadable).
 */
export function withSubject(text: string | undefined, check: Extract<DeclarationCheck, { ok: true }>): string | undefined {
  const current = globalsText(text);
  const target = subjectListOf(current, check.type);
  if (target === undefined) return undefined;
  const result = formEdit(GLOBALS_PATH, current, { kind: 'add', ...target, values: check.values });
  return result.refused !== undefined ? undefined : applyEdits(current, result.edits);
}

/**
 * @brief The `globals.xml` form list a subject of a type is added to, and its
 *        kind, for the form's own add (`declareSubject()`).
 *
 * @param text globals.xml's text, undefined while the project has none.
 * @param type The subject tag.
 * @return Undefined when the text cannot be read.
 */
export function subjectListOf(text: string | undefined, type: string): { readonly list: string; readonly itemKind: string } | undefined {
  const kind = subjectKind(type);
  const list = listOfKind(globalsText(text), kind);
  return list === undefined ? undefined : { list: list.key, itemKind: kind };
}

// maxLenCount
// A typed max_len as a whole number, or undefined when it is not one.
//   maxLen — as typed
function maxLenCount(maxLen: string): number | undefined {
  const trimmed = maxLen.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}
