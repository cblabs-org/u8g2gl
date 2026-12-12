/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/flag-conditions.ts
 * Purpose: The property panel's table of an element's flag conditions
 *          (design_spec §8.4): each `<bind_flag_if_eq>`, `_if_not_eq`, `_if_gt`
 *          and `_if_lt` written inside it, as a variant, a subject, a
 *          `ref_value` and a flag. They are children in the XML, so without
 *          this table a condition could only be written by hand — a gap the
 *          designer must not have (ui_spec §2 principle 8). As everywhere in
 *          the panel, each change is the smallest text edit, computed from the
 *          document's current text with the element found by name.
 * Description: `flagConditions()` reads the conditions from the element's CST,
 *              in document order. `flagConditionEdits()` turns a table action —
 *              add one, remove one, change its variant (the element's tag), its
 *              subject, its `ref_value` or its flag — into CST text edits.
 *              The rules are §8.4's: an int subject, and so an enum subject,
 *              takes all four variants; a bool takes `eq` and `not_eq`, with
 *              `true` or `false`; an enum's `ref_value` may name one of its
 *              values. Choosing a subject the row's variant or reference no
 *              longer fits moves them to ones it does, so the row stays valid.
 *              Pure, so it is tested without a browser.
 *
 * Exports:
 * - FLAG_VARIANTS:        The four variants, in the order the table offers them
 * - FlagVariant:          One variant
 * - FLAG_NAMES:           The flags a condition sets
 * - FlagSubject:          A subject as the table offers it
 * - FlagCondition:        One condition as written
 * - FlagConditionEdit:    A table action
 * - variantsFor():        The variants a subject takes
 * - refValuesFor():       The references offered for a subject by name
 * - flagConditions():     The conditions of one element
 * - flagConditionEdits(): The text edits one action makes
 */

import {
  insertAttribute,
  insertElement,
  parseCst,
  removeElement,
  renameElementTag,
  replaceAttributeValue,
  type CstDocument,
  type CstElement,
  type TextEdit,
} from '@u8g2gl/core/cst/index.js';
import { namedCstElements } from './element-facts';

/** The four variants (§8.4), in the order the table offers them. */
export const FLAG_VARIANTS = ['eq', 'not_eq', 'gt', 'lt'] as const;

/** One variant: the element is `bind_flag_if_<variant>`. */
export type FlagVariant = (typeof FLAG_VARIANTS)[number];

/** The flags a condition sets (§8.4). */
export const FLAG_NAMES = ['hidden', 'disabled'] as const;

/** A subject as the table offers it: its name, type, and an enum's values. */
export interface FlagSubject {
  readonly name: string;
  readonly type: string;
  /** An enum subject's values, in order; undefined for any other. */
  readonly values?: readonly string[];
}

/** One condition as written, in document order. */
export interface FlagCondition {
  readonly variant: FlagVariant;
  /** The subject as written; empty when absent. */
  readonly subject: string;
  /** `ref_value` as written; empty when absent. */
  readonly refValue: string;
  /** The flag as written; empty when absent. */
  readonly flag: string;
  /** Where the condition element is in the text, half-open: what its problems are found by. */
  readonly range: { readonly start: number; readonly end: number };
}

/** A table action: what the user did to one condition, or to the table. */
export type FlagConditionEdit =
  | { readonly kind: 'add'; readonly subject: FlagSubject | undefined }
  | { readonly kind: 'remove'; readonly row: number }
  | { readonly kind: 'variant'; readonly row: number; readonly variant: FlagVariant }
  | { readonly kind: 'subject'; readonly row: number; readonly subject: FlagSubject }
  | { readonly kind: 'ref_value'; readonly row: number; readonly value: string }
  | { readonly kind: 'flag'; readonly row: number; readonly flag: string };

const PREFIX = 'bind_flag_if_';

// variantOf
// A condition element's variant, or undefined for any other child.
function variantOf(tag: string): FlagVariant | undefined {
  if (!tag.startsWith(PREFIX)) return undefined;
  const variant = tag.slice(PREFIX.length);
  return (FLAG_VARIANTS as readonly string[]).includes(variant) ? (variant as FlagVariant) : undefined;
}

// conditionChildren
// An element's condition children, in document order.
function conditionChildren(element: CstElement): CstElement[] {
  return element.children.filter((child): child is CstElement => child.kind === 'element' && variantOf(child.name) !== undefined);
}

// attributeOf
function attributeOf(element: CstElement, name: string): string {
  return element.attributes.find((attribute) => attribute.name === name)?.value ?? '';
}

/**
 * @brief The variants a subject takes (§8.4): all four for an int (an enum is
 *        one), `eq` and `not_eq` for a bool, none for a type no flag compares.
 *        A subject the table does not know, such as a widget's `$prop`, takes
 *        all four, and the validator judges it.
 *
 * @param subject The subject, or undefined when it is not one the project declares.
 */
export function variantsFor(subject: FlagSubject | undefined): readonly FlagVariant[] {
  if (subject === undefined || subject.type === 'int') return FLAG_VARIANTS;
  if (subject.type === 'bool') return ['eq', 'not_eq'];
  return [];
}

/**
 * @brief The references offered for a subject by name: an enum's values, a
 *        bool's `true` and `false`; empty for an int, whose reference is typed.
 *
 * @param subject The subject, or undefined.
 */
export function refValuesFor(subject: FlagSubject | undefined): readonly string[] {
  if (subject?.values !== undefined) return subject.values;
  if (subject?.type === 'bool') return ['true', 'false'];
  return [];
}

// fitsRef
// Whether a reference is one the subject takes (§8.4): an integer for an int,
// or one of an enum's values; true, false, 0 or 1 for a bool.
function fitsRef(subject: FlagSubject, value: string): boolean {
  if (subject.type === 'bool') return ['true', 'false', '0', '1'].includes(value);
  return /^-?\d+$/.test(value) || (subject.values?.includes(value) ?? false);
}

// defaultRef
// The reference a new condition on a subject starts with: an enum's first
// value, `true`, or 0.
function defaultRef(subject: FlagSubject | undefined): string {
  return subject?.values?.[0] ?? (subject?.type === 'bool' ? 'true' : '0');
}

/**
 * @brief The conditions of one element, in document order.
 *
 * @param element The element, in the document's current CST.
 */
export function flagConditions(element: CstElement): FlagCondition[] {
  return conditionChildren(element).map((child) => ({
    variant: variantOf(child.name) ?? 'eq',
    subject: attributeOf(child, 'subject'),
    refValue: attributeOf(child, 'ref_value'),
    flag: attributeOf(child, 'flag'),
    range: { start: child.start, end: child.end },
  }));
}

// escapeAttribute
// A value as it may sit inside double quotes.
function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

// elementIndex
// A child's position among its parent's element children, as insertElement
// counts them.
function elementIndex(parent: CstElement, child: CstElement): number {
  return parent.children.filter((c): c is CstElement => c.kind === 'element').indexOf(child);
}

// setAttribute
// The edits that make one attribute hold `value`.
function setAttribute(cst: CstDocument, element: CstElement, name: string, value: string): TextEdit[] {
  const existing = element.attributes.find((attribute) => attribute.name === name);
  if (existing === undefined) return insertAttribute(cst, element, name, value);
  return existing.value === value ? [] : replaceAttributeValue(existing, value);
}

/**
 * @brief The text edits one table action makes.
 *
 * @param text   The document's current text.
 * @param file   Its project path.
 * @param name   The element's name.
 * @param action The action.
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing, or names an element or row the text no
 *         longer has.
 */
export function flagConditionEdits(text: string, file: string, name: string, action: FlagConditionEdit): TextEdit[] {
  // --- Step 1: The element and its conditions, as the text is now ---
  const { cst } = parseCst(text, file);
  const element = namedCstElements(cst).get(name);
  if (element === undefined) return [];
  const rows = conditionChildren(element);

  // --- Step 2: The action ---
  switch (action.kind) {
    case 'add': {
      // After the last condition; the first goes first among the children.
      const last = rows.at(-1);
      const index = last === undefined ? 0 : elementIndex(element, last) + 1;
      const subject = escapeAttribute(action.subject?.name ?? '');
      const ref = escapeAttribute(defaultRef(action.subject));
      return insertElement(cst, element, index, `<${PREFIX}eq subject="${subject}" ref_value="${ref}" flag="hidden" />`);
    }
    case 'remove': {
      const row = rows[action.row];
      return row === undefined ? [] : removeElement(cst, row);
    }
    case 'variant': {
      const row = rows[action.row];
      return row === undefined || variantOf(row.name) === action.variant ? [] : renameElementTag(row, `${PREFIX}${action.variant}`);
    }
    case 'subject': {
      const row = rows[action.row];
      if (row === undefined) return [];
      const edits = setAttribute(cst, row, 'subject', action.subject.name);
      // A variant or reference the new subject does not take moves to one it does.
      const variants = variantsFor(action.subject);
      const variant = variantOf(row.name);
      if (variant !== undefined && variants.length > 0 && !variants.includes(variant)) edits.push(...renameElementTag(row, `${PREFIX}${variants[0]}`));
      if (!fitsRef(action.subject, attributeOf(row, 'ref_value'))) edits.push(...setAttribute(cst, row, 'ref_value', defaultRef(action.subject)));
      return edits;
    }
    case 'ref_value': {
      const row = rows[action.row];
      return row === undefined ? [] : setAttribute(cst, row, 'ref_value', action.value);
    }
    case 'flag': {
      const row = rows[action.row];
      return row === undefined ? [] : setAttribute(cst, row, 'flag', action.flag);
    }
  }
}
