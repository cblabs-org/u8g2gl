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
 *              Its `<bind>` declarations (§13.1) are a second table, edited as
 *              the props are: add appends a `<bind>` after the last one (or
 *              the last prop); set writes its `name` or `type`; its target is
 *              either `setter=`, a bind method the class declares, or, on a
 *              layout + C++ widget, `prop=`, one of the widget's own props,
 *              whose subject type the bind then takes; remove deletes it. A
 *              bind is named by nothing outside its manifest but an instance's
 *              attribute, which the validator reports, so a rename is a plain
 *              set.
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
 * - API_BIND_TYPES:     The subject types a bind may take (§8)
 * - BindRow:            One `<bind>` as its table shows it
 * - BindAction:         One action on the binds table
 * - bindRows():         The manifest's binds, in order
 * - bindEdits():        The edits one binds-table action makes
 * - bindTypeOfProp():   The subject type a prop= bind of a prop takes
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
export const API_PROP_TYPES: readonly PropType[] = ['string', 'int', 'time', 'bool', 'enum', 'font', 'image', 'subject', 'style', 'color', 'points'];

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

/** The subject types a `<bind>` may declare (§8), in the order its table offers them. */
export const API_BIND_TYPES: readonly string[] = ['int', 'bool', 'string', 'time', 'series'];

/** One `<bind>` as its table shows it: each attribute as written, if it is. */
export interface BindRow {
  readonly name: string;
  readonly type: string;
  /** `setter=` as written; absent means the bind's own name, or a prop= bind. */
  readonly setter: string | undefined;
  /** `prop=` as written: a layout + C++ widget's generated bind. */
  readonly prop: string | undefined;
  /** Where the row's element is, for its problems. */
  readonly range: { readonly start: number; readonly end: number };
}

/** One action on the binds table, on the row at `index` in its order. */
export type BindAction =
  | {
      readonly kind: 'add';
      /** The prop a layout + C++ widget's new bind feeds; undefined for a `setter=` bind. */
      readonly prop: string | undefined;
    }
  | { readonly kind: 'remove'; readonly index: number }
  | { readonly kind: 'set'; readonly index: number; readonly attribute: 'name' | 'type'; readonly value: string }
  | {
      readonly kind: 'target';
      readonly index: number;
      /** `setter=` a method, or `prop=` one of the widget's props. */
      readonly mode: 'setter' | 'prop';
      readonly value: string;
    };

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

// bindsOf
// The manifest's <bind> rows, in order.
//   cst — the manifest's tree
function bindsOf(cst: CstDocument): readonly CstElement[] {
  const { api } = apiOf(cst);
  return api === undefined ? [] : childElements(api).filter((child) => child.name === 'bind');
}

/**
 * @brief The subject type a `prop=` bind of a prop takes (§13.2): an int, a
 *        bool or a string prop's own; undefined for any other type, which no
 *        subject carries.
 *
 * @param propType The prop's type, as written.
 */
export function bindTypeOfProp(propType: string): string | undefined {
  return propType === 'int' || propType === 'bool' || propType === 'string' ? propType : undefined;
}

/**
 * @brief The manifest's binds, in the order its `<api>` declares them.
 *
 * @param cst The manifest's tree.
 */
export function bindRows(cst: CstDocument): BindRow[] {
  return bindsOf(cst).map((bind) => ({
    name: attributeOf(bind, 'name') ?? '',
    type: attributeOf(bind, 'type') ?? '',
    setter: attributeOf(bind, 'setter'),
    prop: attributeOf(bind, 'prop'),
    range: { start: bind.start, end: bind.end },
  }));
}

// setOrInsert
// The edits that make one attribute hold `value`.
function setOrInsert(cst: CstDocument, element: CstElement, name: string, value: string): TextEdit[] {
  const existing = element.attributes.find((attribute) => attribute.name === name);
  if (existing === undefined) return insertAttribute(cst, element, name, value);
  return existing.value === value ? [] : replaceAttributeValue(existing, value);
}

/**
 * @brief The text edits one binds-table action makes to the manifest.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The action.
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing or names a row the text no longer has.
 */
export function bindEdits(text: string, file: string, action: BindAction): TextEdit[] {
  const { cst } = parseCst(text, file);
  const { api, props } = apiOf(cst);
  const binds = bindsOf(cst);
  switch (action.kind) {
    case 'add': {
      if (api === undefined) return [];
      // --- After the last bind, else the last prop, else first in the <api> ---
      const after = binds.at(-1) ?? props.at(-1);
      const index = after === undefined ? 0 : childElements(api).indexOf(after) + 1;
      const taken = new Set(binds.map((bind) => attributeOf(bind, 'name')));
      if (action.prop !== undefined) {
        // A prop= bind is named after its prop and takes the prop's subject type.
        const prop = props.find((candidate) => attributeOf(candidate, 'name') === action.prop);
        const type = bindTypeOfProp(prop === undefined ? '' : (attributeOf(prop, 'type') ?? '')) ?? 'int';
        let name = `bind_${action.prop}`;
        for (let n = 2; taken.has(name); n += 1) name = `bind_${action.prop}_${n}`;
        return insertElement(cst, api, index, `<bind name="${name}" type="${type}" prop="${action.prop}" />`);
      }
      let n = 1;
      while (taken.has(`bind_${n}`)) n += 1;
      return insertElement(cst, api, index, `<bind name="bind_${n}" type="int" setter="bind_${n}" />`);
    }
    case 'remove': {
      const bind = binds[action.index];
      return bind === undefined ? [] : removeElement(cst, bind);
    }
    case 'set': {
      const bind = binds[action.index];
      return bind === undefined ? [] : setOrInsert(cst, bind, action.attribute, action.value);
    }
    case 'target': {
      const bind = binds[action.index];
      if (bind === undefined) return [];
      const other = bind.attributes.find((attribute) => attribute.name === (action.mode === 'setter' ? 'prop' : 'setter'));
      const edits = other === undefined ? [] : removeAttribute(cst, other);
      // --- The target, and for a prop= bind the prop's subject type ---
      edits.push(...setOrInsert(cst, bind, action.mode, action.value));
      if (action.mode === 'prop') {
        const prop = props.find((candidate) => attributeOf(candidate, 'name') === action.value);
        const type = bindTypeOfProp(prop === undefined ? '' : (attributeOf(prop, 'type') ?? ''));
        if (type !== undefined) edits.push(...setOrInsert(cst, bind, 'type', type));
      }
      return edits;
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
