/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/widget-api.ts
 * Purpose: A widget's `<api>` as the property panel edits it (ui_spec §7.2):
 *          its props as table rows, the text each table action writes,
 *          where the project refers to a prop, and what renaming one changes
 *          in every file. Kept apart from the component so every rule is
 *          tested on text, as the static child tables are.
 * Description: The rows are the `<prop>` children of the manifest's `<api>`,
 *              in order. Each action is minimal text edits to the manifest
 *              ([UD-3]): add appends `<prop name="prop_N" type="string" />`;
 *              set writes or removes one attribute; move swaps two rows'
 *              texts; remove deletes a row's lines. A prop is referred to in
 *              two ways, and both are found by tag and name, never by a
 *              mangled identifier:
 *              - as `$name` in the widget's own `<view>`, in any attribute of
 *                any element or directive in it, whole or inside an
 *                expression;
 *              - as an attribute named after it on an instance of the widget,
 *                in a screen or in another widget's `<view>`.
 *              Removing a referred-to prop is refused, naming each
 *              reference. Renaming rewrites the declaration, every `$name` and
 *              every instance's attribute: one set of edits per file, so each
 *              file is one undo stop, as the globals rename is (ui_spec §6.4).
 *              A rename is refused for a name §13.4 forbids, one the widget
 *              already has (its own props or those it inherits, `name`
 *              included), or a file that would change but does not parse.
 *
 * Exports:
 * - API_PROP_TYPES:     The types a prop may have (§13.2)
 * - ApiRow:             One prop as the table shows it
 * - ApiAction:          One table action
 * - PropReference:      One place the project refers to a prop
 * - PropRenamePlan:     The edits a rename makes, per file, or why not
 * - apiRows():          The manifest's props, in order
 * - apiEdits():         The edits one table action makes
 * - propReferences():   Every reference to a prop in the project
 * - planPropRename():   The plan for renaming a prop
 */

import {
  insertAttribute,
  insertElement,
  parseCst,
  removeAttribute,
  removeElement,
  replaceAttributeValue,
  type CstDocument,
  type CstElement,
  type TextEdit,
} from '@u8g2gl/core/cst/index.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';
import type { PropType } from '@u8g2gl/core/schema/widget-manifest.js';
import { classifyProjectFile } from '../project/project-model';

/** The types a prop may declare (design_spec §13.2), in the order the table offers them. */
export const API_PROP_TYPES: readonly PropType[] = ['string', 'int', 'bool', 'enum', 'font', 'image', 'subject', 'style', 'color'];

/** One `<prop>` as the table shows it: each attribute as written, if it is. */
export interface ApiRow {
  readonly name: string;
  readonly type: string;
  readonly default: string | undefined;
  readonly required: boolean;
  readonly help: string | undefined;
  /** An enum's values, comma-separated as written. */
  readonly values: string | undefined;
  /** Where the row's element is, for its problems. */
  readonly range: { readonly start: number; readonly end: number };
}

/** One table action, on the row at `index` in the table's order. */
export type ApiAction =
  | { readonly kind: 'add' }
  | { readonly kind: 'remove'; readonly index: number }
  | { readonly kind: 'move'; readonly index: number; readonly by: -1 | 1 }
  | {
      readonly kind: 'set';
      readonly index: number;
      readonly attribute: 'type' | 'default' | 'required' | 'help' | 'values';
      /** The decoded value, or undefined to remove the attribute. */
      readonly value: string | undefined;
    };

/** One place the project refers to a prop. */
export interface PropReference {
  readonly file: string;
  /** 1-based. */
  readonly line: number;
  readonly column: number;
  /** `'$name'` in the widget's own `<view>`, or an instance's attribute. */
  readonly kind: 'reference' | 'argument';
}

/** What renaming a prop changes, one entry per file, or why it cannot. */
export type PropRenamePlan =
  | { readonly ok: true; readonly files: readonly { readonly file: string; readonly edits: readonly TextEdit[] }[] }
  | { readonly ok: false; readonly reason: string };

// childElements
// An element's element children, in order.
function childElements(element: CstElement): CstElement[] {
  return element.children.filter((child): child is CstElement => child.kind === 'element');
}

// apiOf
// The manifest's <api>, and its <prop> rows.
//   cst — the manifest's tree
function apiOf(cst: CstDocument): { readonly api: CstElement | undefined; readonly props: readonly CstElement[] } {
  const api = cst.root?.name === 'widget' ? childElements(cst.root).find((child) => child.name === 'api') : undefined;
  return { api, props: api === undefined ? [] : childElements(api).filter((child) => child.name === 'prop') };
}

// attributeOf
// One attribute's decoded value, if written.
function attributeOf(element: CstElement, name: string): string | undefined {
  return element.attributes.find((attribute) => attribute.name === name)?.value;
}

/**
 * @brief The manifest's props, in the order its `<api>` declares them.
 *
 * @param cst The manifest's tree.
 */
export function apiRows(cst: CstDocument): ApiRow[] {
  return apiOf(cst).props.map((prop) => ({
    name: attributeOf(prop, 'name') ?? '',
    type: attributeOf(prop, 'type') ?? '',
    default: attributeOf(prop, 'default'),
    required: attributeOf(prop, 'required') === 'true',
    help: attributeOf(prop, 'help'),
    values: attributeOf(prop, 'values'),
    range: { start: prop.start, end: prop.end },
  }));
}

/**
 * @brief The text edits one table action makes to the manifest.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The action.
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing or names a row the text no longer has.
 */
export function apiEdits(text: string, file: string, action: ApiAction): TextEdit[] {
  const { cst } = parseCst(text, file);
  const { api, props } = apiOf(cst);
  switch (action.kind) {
    case 'add': {
      if (api === undefined) return [];
      const taken = new Set(props.map((prop) => attributeOf(prop, 'name')));
      let n = 1;
      while (taken.has(`prop_${n}`)) n += 1;
      return insertElement(cst, api, props.length === 0 ? 0 : childElements(api).indexOf(props[props.length - 1]!) + 1, `<prop name="prop_${n}" type="string" />`);
    }
    case 'remove': {
      const prop = props[action.index];
      return prop === undefined ? [] : removeElement(cst, prop);
    }
    case 'move': {
      const a = props[action.index];
      const b = props[action.index + action.by];
      if (a === undefined || b === undefined) return [];
      // Swap the two rows' texts in place, so indentation stays where it is.
      const textOf = (element: CstElement): string => cst.text.slice(element.start, element.end);
      return [
        { start: a.start, end: a.end, text: textOf(b) },
        { start: b.start, end: b.end, text: textOf(a) },
      ];
    }
    case 'set': {
      const prop = props[action.index];
      if (prop === undefined) return [];
      const existing = prop.attributes.find((attribute) => attribute.name === action.attribute);
      if (action.value === undefined) return existing === undefined ? [] : removeAttribute(cst, existing);
      return existing === undefined ? insertAttribute(cst, prop, action.attribute, action.value) : replaceAttributeValue(existing, action.value);
    }
  }
}

/**
 * A `$name` token, as expansion reads one: `$` and an identifier, not followed
 * by more of one. The name goes into the pattern unescaped, which is safe
 * because a prop name is an identifier (§13.4) and holds no pattern syntax.
 */
function tokenFor(prop: string): RegExp {
  return new RegExp(`\\$${prop}(?![A-Za-z0-9_])`, 'g');
}

// walk
// Every element below `element`, depth-first in document order.
function walk(element: CstElement, visit: (element: CstElement) => void): void {
  for (const child of childElements(element)) {
    visit(child);
    walk(child, visit);
  }
}

// instanceScopes
// Where instances of a widget can be written in one file: a screen's whole
// tree, or a widget manifest's <view>.
//   cst  — the file's tree
//   path — its project path
function instanceScopes(cst: CstDocument, path: string): CstElement[] {
  const kind = classifyProjectFile(path);
  if (cst.root === undefined) return [];
  if (kind === 'screen') return [cst.root];
  if (kind === 'widget') return childElements(cst.root).filter((child) => child.name === 'view');
  return [];
}

/** One reference with the edit a rename makes to it. */
interface Found {
  readonly reference: PropReference;
  /** The edits that rename it, given the new name. */
  readonly rename: (to: string) => TextEdit[];
}

// findReferences
// Every reference to a prop, in path order then document order, each with
// the edit that renames it; and the files that hold the old name but do not
// parse, where references cannot be found safely.
//   texts    — every project document's text, by path
//   widget   — the widget's tag
//   manifest — its manifest's path
//   prop     — the prop's name
function findReferences(texts: ReadonlyMap<string, string>, widget: string, manifest: string, prop: string): { found: Found[]; unreadable: string[] } {
  const found: Found[] = [];
  const unreadable: string[] = [];
  const paths = [...texts.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const path of paths) {
    const text = texts.get(path) ?? '';
    const kind = classifyProjectFile(path);
    if ((kind !== 'screen' && kind !== 'widget') || !text.includes(prop)) continue;
    const { cst, diagnostics } = parseCst(text, path);
    if (diagnostics.some((d) => d.severity === 'error')) {
      unreadable.push(path);
      continue;
    }
    const at = (offset: number, kind: PropReference['kind']): PropReference => ({ file: path, ...cst.lines.locate(offset), kind });
    for (const scope of instanceScopes(cst, path)) {
      // --- An instance's attribute named after the prop ---
      walk(scope, (element) => {
        if (element.name !== widget) return;
        const attribute = element.attributes.find((candidate) => candidate.name === prop);
        if (attribute === undefined) return;
        found.push({
          reference: at(attribute.start, 'argument'),
          rename: (to) => [{ ...attribute.nameRange, text: to }],
        });
      });
      // --- `$prop` in the widget's own <view> ---
      if (path !== manifest) continue;
      walk(scope, (element) => {
        for (const attribute of element.attributes) {
          if (!tokenFor(prop).test(attribute.value)) continue;
          found.push({
            reference: at(attribute.start, 'reference'),
            rename: (to) => replaceAttributeValue(attribute, attribute.value.replace(tokenFor(prop), `$${to}`)),
          });
        }
      });
    }
  }
  return { found, unreadable };
}

/**
 * @brief Every place the project refers to one of a widget's props.
 *
 * @param texts    Every project document's current text, by path.
 * @param widget   The widget's tag.
 * @param manifest Its manifest's path.
 * @param prop     The prop's name.
 * @return The references, in path order then document order.
 */
export function propReferences(texts: ReadonlyMap<string, string>, widget: string, manifest: string, prop: string): PropReference[] {
  return findReferences(texts, widget, manifest, prop).found.map((entry) => entry.reference);
}

/**
 * @brief What renaming a prop changes in every file, before anything is written.
 *
 * @param texts    Every project document's current text, by path.
 * @param widget   The widget's tag.
 * @param manifest Its manifest's path.
 * @param from     The prop's name now.
 * @param to       The new name.
 * @param taken    Every name the widget's instances already take: its own
 *                 props and those it inherits, `name` included.
 * @return One entry per file that changes, the manifest first; or why not.
 */
export function planPropRename(
  texts: ReadonlyMap<string, string>,
  widget: string,
  manifest: string,
  from: string,
  to: string,
  taken: ReadonlySet<string>,
): PropRenamePlan {
  // --- Step 1: The new name itself ---
  const name = to.trim();
  if (name === from) return { ok: false, reason: `It is already called ${from}.` };
  const invalid = checkNameRule(name, undefined, 'prop');
  if (name === '' || invalid !== undefined) return { ok: false, reason: invalid?.message ?? 'A prop needs a name.' };
  if (taken.has(name)) return { ok: false, reason: `<${widget}> already takes an attribute called ${name}, so its instances could not tell the two apart.` };

  // --- Step 2: The declaration, and every reference ---
  const text = texts.get(manifest);
  const cst = text === undefined ? undefined : parseCst(text, manifest).cst;
  const declaration = cst === undefined ? undefined : apiOf(cst).props.find((prop) => attributeOf(prop, 'name') === from);
  const attribute = declaration?.attributes.find((candidate) => candidate.name === 'name');
  if (attribute === undefined) return { ok: false, reason: `${manifest} declares no prop ${from}.` };
  const { found, unreadable } = findReferences(texts, widget, manifest, from);
  if (unreadable.length > 0) return { ok: false, reason: `${unreadable.join(', ')} ${unreadable.length === 1 ? 'is' : 'are'} not well-formed, so its references cannot be renamed safely.` };

  // --- Step 3: One set of edits per file, the manifest first ---
  const byFile = new Map<string, TextEdit[]>([[manifest, replaceAttributeValue(attribute, name)]]);
  for (const entry of found) {
    const edits = byFile.get(entry.reference.file) ?? [];
    edits.push(...entry.rename(name));
    byFile.set(entry.reference.file, edits);
  }
  return { ok: true, files: [...byFile].map(([file, edits]) => ({ file, edits })) };
}
