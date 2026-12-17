/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/widget-collections.ts
 * Purpose: A widget's `<data>` blocks and static-child `<element>` types
 *          (design_spec §6.5, §9.2) as the `<api>` editor declares them
 *          (ui_spec §7.2), so neither is XML-only. Kept apart from the
 *          component, as the props table's rules are (widget-api.ts), so every
 *          rule is tested on text.
 * Description: Both live in the manifest's `<api>` beside the props and binds,
 *              and only a widget with a C++ class of its own takes either: a
 *              C++-only or a layout + C++ widget, the validator's own test
 *              (`hasOwnClass`), since each names a method on that class.
 *
 *              A `<data>` is a name, its `access` method (suggested from the
 *              name: `add_` and the name made singular), its help, and its
 *              capacity: none, one of the widget's int props, or an int prop
 *              created with it. The created prop has no `setter=`, so on a
 *              layout + C++ widget it is a template parameter the class need
 *              not declare: the one prop a widget with C++ gains here. Its
 *              `<field>`s are added, renamed, typed (the validator's
 *              DATA_FIELD_TYPES) with `max_len` on a string and `values` on an
 *              enum, given help, and removed. An `<element>` is a name, its
 *              `access` (`add_` and the name), its help and its `<arg>`s, each
 *              a name, a type (the validator's STATIC_ARG_TYPES), an enum's
 *              `values` and `emit`, and help.
 *
 *              Each action is minimal text edits to the manifest ([UD-3]),
 *              landed by the controller as one undo stop. Adding a `<data>`
 *              with a new capacity prop is two insertions, made one after the
 *              other on the text and returned as one edit, so both are one
 *              stop even into an empty `<api>`. Changing a field's or an
 *              argument's type removes the attributes only another type takes,
 *              which the validator would otherwise refuse.
 *
 * Exports:
 * - API_FIELD_TYPES:        The types a `<field>` may have (the validator's list)
 * - API_ARG_TYPES:          The types an `<arg>` may have (the validator's list)
 * - DataFieldRow, DataRow:  A `<data>` and its fields as the table shows them
 * - ElementArgRow, ElementRow: An `<element>` and its args as the table shows them
 * - CapacityChoice:         A `<data>`'s capacity: none, a prop, or a new prop
 * - DataAction, ElementAction: One action on either table
 * - dataRows(), elementRows(): The manifest's declarations, in order
 * - singularOf():           A plural name made singular, for an access suggestion
 * - suggestedAccess():      The access method suggested for a name
 * - suggestedCapacityProp(): The capacity prop suggested for a `<data>`'s name
 * - dataRefusal(), elementAddRefusal(): Why an action would be refused, if it would
 * - dataEdits(), elementEdits(): The edits one action makes
 */

import {
  applyEdits,
  encodeAttributeValue,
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
import { DATA_FIELD_TYPES, type PropType } from '@u8g2gl/core/schema/widget-manifest.js';
import { STATIC_ARG_TYPES } from '@u8g2gl/core/validator/static-child-rules.js';
import { CPP_KEYWORDS } from '@u8g2gl/core/schema/cpp-keywords.js';

/** The types a `<field>` may declare: the validator's own list (data-rules.ts). */
export const API_FIELD_TYPES: readonly PropType[] = DATA_FIELD_TYPES;

/** The types an `<arg>` may declare: the validator's own list (static-child-rules.ts). */
export const API_ARG_TYPES: readonly PropType[] = STATIC_ARG_TYPES;

/** Where a row's element is, for its problems. */
interface Located {
  readonly range: { readonly start: number; readonly end: number };
}

/** One `<field>` as written. */
export interface DataFieldRow extends Located {
  readonly name: string;
  readonly type: string;
  readonly maxLen: string | undefined;
  readonly values: string | undefined;
  readonly help: string | undefined;
}

/** One `<data>` as written, with its fields in order. */
export interface DataRow extends Located {
  readonly name: string;
  readonly access: string;
  readonly capacity: string | undefined;
  readonly help: string | undefined;
  /** Its open tag, where its own problems are located. */
  readonly head: { readonly start: number; readonly end: number };
  readonly fields: readonly DataFieldRow[];
}

/** One `<arg>` as written. */
export interface ElementArgRow extends Located {
  readonly name: string;
  readonly type: string;
  readonly values: string | undefined;
  readonly emit: string | undefined;
  readonly help: string | undefined;
}

/** One `<element>` as written, with its args in order. */
export interface ElementRow extends Located {
  readonly name: string;
  readonly access: string;
  readonly help: string | undefined;
  /** Its open tag, where its own problems are located. */
  readonly head: { readonly start: number; readonly end: number };
  readonly args: readonly ElementArgRow[];
}

/** A `<data>`'s capacity: none written, an int prop the widget has, or one created with it. */
export type CapacityChoice =
  | { readonly kind: 'none' }
  | { readonly kind: 'prop'; readonly prop: string }
  | { readonly kind: 'new'; readonly prop: string; readonly default: string };

/** One action on the data table; `index` is a `<data>`'s, `field` a field's within it. */
export type DataAction =
  | { readonly kind: 'add'; readonly name: string; readonly access: string; readonly help: string | undefined; readonly capacity: CapacityChoice }
  | { readonly kind: 'remove'; readonly index: number }
  | {
      readonly kind: 'set';
      readonly index: number;
      readonly attribute: 'name' | 'access' | 'help';
      /** The decoded value, or undefined to remove it (help only). */
      readonly value: string | undefined;
    }
  | { readonly kind: 'capacity'; readonly index: number; readonly capacity: CapacityChoice }
  | { readonly kind: 'add-field'; readonly index: number }
  | { readonly kind: 'remove-field'; readonly index: number; readonly field: number }
  | {
      readonly kind: 'set-field';
      readonly index: number;
      readonly field: number;
      readonly attribute: 'name' | 'type' | 'max_len' | 'values' | 'help';
      /** The decoded value, or undefined to remove it (not name or type). */
      readonly value: string | undefined;
    };

/** One action on the static-child table; `index` is an `<element>`'s, `arg` an arg's within it. */
export type ElementAction =
  | { readonly kind: 'add'; readonly name: string; readonly access: string; readonly help: string | undefined }
  | { readonly kind: 'remove'; readonly index: number }
  | {
      readonly kind: 'set';
      readonly index: number;
      readonly attribute: 'name' | 'access' | 'help';
      /** The decoded value, or undefined to remove it (help only). */
      readonly value: string | undefined;
    }
  | { readonly kind: 'add-arg'; readonly index: number }
  | { readonly kind: 'remove-arg'; readonly index: number; readonly arg: number }
  | {
      readonly kind: 'set-arg';
      readonly index: number;
      readonly arg: number;
      readonly attribute: 'name' | 'type' | 'values' | 'emit' | 'help';
      /** The decoded value, or undefined to remove it (not name or type). */
      readonly value: string | undefined;
    };

/** A C++ identifier, as an access method must be (the validator's rule). */
const CPP_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A string field's `max_len` when it is added: Declare a subject's default (ui_spec §6). */
const NEW_FIELD_MAX_LEN = '32';

// childElements
// An element's element children, in order.
function childElements(element: CstElement): CstElement[] {
  return element.children.filter((child): child is CstElement => child.kind === 'element');
}

// attributeOf
// One attribute's decoded value, if written.
function attributeOf(element: CstElement, name: string): string | undefined {
  return element.attributes.find((attribute) => attribute.name === name)?.value;
}

// apiOf
// The manifest's <api>, if it has one.
function apiOf(cst: CstDocument): CstElement | undefined {
  return cst.root?.name === 'widget' ? childElements(cst.root).find((child) => child.name === 'api') : undefined;
}

// declared
// The <api>'s children with one tag, in order.
function declared(cst: CstDocument, tag: 'prop' | 'data' | 'element'): CstElement[] {
  const api = apiOf(cst);
  return api === undefined ? [] : childElements(api).filter((child) => child.name === tag);
}

// within
// One block's children with one tag, in order.
function within(block: CstElement | undefined, tag: 'field' | 'arg'): CstElement[] {
  return block === undefined ? [] : childElements(block).filter((child) => child.name === tag);
}

/**
 * @brief The manifest's `<data>` blocks, in order, each with its fields.
 *
 * @param cst The manifest's tree.
 */
export function dataRows(cst: CstDocument): DataRow[] {
  return declared(cst, 'data').map((data) => ({
    name: attributeOf(data, 'name') ?? '',
    access: attributeOf(data, 'access') ?? '',
    capacity: attributeOf(data, 'capacity'),
    help: attributeOf(data, 'help'),
    range: { start: data.start, end: data.end },
    head: { start: data.openTag.start, end: data.openTag.end },
    fields: within(data, 'field').map((field) => ({
      name: attributeOf(field, 'name') ?? '',
      type: attributeOf(field, 'type') ?? '',
      maxLen: attributeOf(field, 'max_len'),
      values: attributeOf(field, 'values'),
      help: attributeOf(field, 'help'),
      range: { start: field.start, end: field.end },
    })),
  }));
}

/**
 * @brief The manifest's static-child `<element>` types, in order, each with its args.
 *
 * @param cst The manifest's tree.
 */
export function elementRows(cst: CstDocument): ElementRow[] {
  return declared(cst, 'element').map((element) => ({
    name: attributeOf(element, 'name') ?? '',
    access: attributeOf(element, 'access') ?? '',
    help: attributeOf(element, 'help'),
    range: { start: element.start, end: element.end },
    head: { start: element.openTag.start, end: element.openTag.end },
    args: within(element, 'arg').map((arg) => ({
      name: attributeOf(arg, 'name') ?? '',
      type: attributeOf(arg, 'type') ?? '',
      values: attributeOf(arg, 'values'),
      emit: attributeOf(arg, 'emit'),
      help: attributeOf(arg, 'help'),
      range: { start: arg.start, end: arg.end },
    })),
  }));
}

/**
 * @brief A plural English name made singular, as far as an identifier needs:
 *        `headlines` → `headline`, `entries` → `entry`, `boxes` → `box`. A
 *        name that is not plural is itself.
 *
 * @param name An identifier.
 */
export function singularOf(name: string): string {
  if (/[^aeiou]ies$/.test(name)) return `${name.slice(0, -3)}y`;
  if (/(ss|x|z|ch|sh)es$/.test(name)) return name.slice(0, -2);
  if (/[^su]s$/.test(name)) return name.slice(0, -1);
  return name;
}

/**
 * @brief The access method suggested for a `<data>` or `<element>` name: `add_`
 *        and the name made singular, as the fixtures and examples name them
 *        (`headlines` → `add_headline`, `column` → `add_column`).
 *
 * @param name The block's name; empty suggests nothing.
 */
export function suggestedAccess(name: string): string {
  const trimmed = name.trim();
  return trimmed === '' ? '' : `add_${singularOf(trimmed)}`;
}

/**
 * @brief The capacity prop suggested for a `<data>`'s name: `max_` and the name
 *        (`headlines` → `max_headlines`), as the fixtures name theirs.
 *
 * @param name The block's name; empty suggests nothing.
 */
export function suggestedCapacityProp(name: string): string {
  const trimmed = name.trim();
  return trimmed === '' ? '' : `max_${trimmed}`;
}

// identifierRefusal
// Why a name or access method is refused, or undefined: it must be a C++
// identifier that is not a keyword, as the validator holds access= to and as
// a generated name must be.
//   what  — "A <data>'s name", for the message
//   value — as typed
function identifierRefusal(what: string, value: string): string | undefined {
  if (value === '') return `${what} is needed.`;
  if (!CPP_IDENTIFIER.test(value) || CPP_KEYWORDS.has(value)) return `${what} must be a C++ identifier, not '${value}'.`;
  return undefined;
}

// capacityRefusal
// Why a capacity choice is refused, or undefined: a prop must be an int prop
// the widget has; a new one a name no prop has, with a whole-number default.
//   cst      — the manifest's tree
//   capacity — the choice
function capacityRefusal(cst: CstDocument, capacity: CapacityChoice): string | undefined {
  const props = declared(cst, 'prop').map((prop) => ({ name: attributeOf(prop, 'name') ?? '', type: attributeOf(prop, 'type') ?? '' }));
  if (capacity.kind === 'prop' && !props.some((prop) => prop.name === capacity.prop && prop.type === 'int')) {
    return `The widget has no int prop '${capacity.prop}' to take the capacity from.`;
  }
  if (capacity.kind === 'new') {
    const name = capacity.prop.trim();
    const refusal = identifierRefusal("The capacity prop's name", name);
    if (refusal !== undefined) return refusal;
    if (props.some((prop) => prop.name === name)) return `The widget already has a prop '${name}': choose it, or name the new one differently.`;
    if (!/^\d+$/.test(capacity.default.trim())) return `The capacity's default must be a whole number, not '${capacity.default}'.`;
  }
  return undefined;
}

/**
 * @brief Why a data-table action would be refused, or undefined when it can
 *        be made. An add's name and access must be identifiers, its name not
 *        taken by another `<data>`; an add's or a capacity change's prop must
 *        be an int prop the widget has, and a new one a name no prop has, with
 *        a whole-number default. Every other action is never refused here.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The action.
 */
export function dataRefusal(text: string, file: string, action: DataAction): string | undefined {
  if (action.kind !== 'add' && action.kind !== 'capacity') return undefined;
  const { cst } = parseCst(text, file);
  if (apiOf(cst) === undefined) return 'The manifest has no <api> to declare it in.';
  if (action.kind === 'add') {
    const name = action.name.trim();
    const refusal = identifierRefusal("The <data>'s name", name) ?? identifierRefusal('The access method', action.access.trim());
    if (refusal !== undefined) return refusal;
    if (dataRows(cst).some((row) => row.name === name)) return `The widget already declares <data name="${name}">.`;
  }
  return capacityRefusal(cst, action.capacity);
}

/**
 * @brief Why adding an `<element>` would be refused, or undefined: its name and
 *        access must be identifiers, its name not taken by another `<element>`.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The add.
 */
export function elementAddRefusal(text: string, file: string, action: Extract<ElementAction, { kind: 'add' }>): string | undefined {
  const { cst } = parseCst(text, file);
  if (apiOf(cst) === undefined) return 'The manifest has no <api> to declare it in.';
  const name = action.name.trim();
  const refusal = identifierRefusal("The static child's name", name) ?? identifierRefusal('The access method', action.access.trim());
  if (refusal !== undefined) return refusal;
  if (elementRows(cst).some((row) => row.name === name)) return `The widget already declares <element name="${name}">.`;
  return undefined;
}

// fragment
// One self-closing element's text, its attributes in the order given and
// each value encoded; an undefined value is not written.
//   tag        — the element
//   attributes — name and value pairs
function fragment(tag: string, attributes: readonly (readonly [string, string | undefined])[]): string {
  const written = attributes.filter((entry): entry is readonly [string, string] => entry[1] !== undefined);
  return `<${tag}${written.map(([name, value]) => ` ${name}="${encodeAttributeValue(value, '"')}"`).join('')} />`;
}

// composed
// The edits that make several steps in turn, each computed on the text the
// one before left, as one edit spanning what changed. Two insertions into
// the same parent would otherwise collide when it is empty; one edit is also
// one undo stop.
//   text  — the manifest's current text
//   file  — its project path
//   steps — each step's edits, from the tree of the text so far
function composed(text: string, file: string, steps: readonly ((cst: CstDocument) => TextEdit[])[]): TextEdit[] {
  let current = text;
  for (const step of steps) current = applyEdits(current, step(parseCst(current, file).cst));
  if (current === text) return [];
  // --- The span that differs: the common prefix and suffix are kept ---
  let prefix = 0;
  while (prefix < text.length && prefix < current.length && text[prefix] === current[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < text.length - prefix && suffix < current.length - prefix && text[text.length - 1 - suffix] === current[current.length - 1 - suffix]) suffix += 1;
  return [{ start: prefix, end: text.length - suffix, text: current.slice(prefix, current.length - suffix) }];
}

// setOrInsert
// The edits that make one attribute hold `value`, or remove it when undefined.
function setOrInsert(cst: CstDocument, element: CstElement, name: string, value: string | undefined): TextEdit[] {
  const existing = element.attributes.find((attribute) => attribute.name === name);
  if (value === undefined) return existing === undefined ? [] : removeAttribute(cst, existing);
  if (existing === undefined) return insertAttribute(cst, element, name, value);
  return existing.value === value ? [] : replaceAttributeValue(existing, value);
}

// retyped
// The edits that give a field or an argument a new type, removing each
// attribute only another type takes: the validator refuses `max_len` and
// `repeat` off a string, `min` and `max` off an int, and `values` (and an
// arg's `emit`) off an enum.
//   cst     — the manifest's tree
//   element — the <field> or <arg>
//   type    — the new type
function retyped(cst: CstDocument, element: CstElement, type: string): TextEdit[] {
  const edits = setOrInsert(cst, element, 'type', type);
  const keeps: Readonly<Record<string, string>> = { max_len: 'string', repeat: 'string', min: 'int', max: 'int', values: 'enum', emit: 'enum' };
  for (const attribute of element.attributes) {
    const owner = keeps[attribute.name];
    if (owner !== undefined && owner !== type) edits.push(...removeAttribute(cst, attribute));
  }
  return edits;
}

// freeName
// The first `<stem>_N` none of `taken` is, counting from the row's position
// (one past those already there), so a new row's number says where it is.
function freeName(stem: string, taken: readonly string[]): string {
  let n = taken.length + 1;
  while (taken.includes(`${stem}_${n}`)) n += 1;
  return `${stem}_${n}`;
}

// afterLast
// Where a new child goes in the <api>: after the last of the first tag in
// `after` the <api> has; else before the first of the first tag in `before`
// it has; else at its end.
//   api    — the <api>
//   after  — tags in order of preference
//   before — likewise, when none of `after` is there
function afterLast(api: CstElement, after: readonly string[], before: readonly string[] = []): number {
  const children = childElements(api);
  for (const tag of after) {
    const last = children.filter((child) => child.name === tag).at(-1);
    if (last !== undefined) return children.indexOf(last) + 1;
  }
  for (const tag of before) {
    const first = children.findIndex((child) => child.name === tag);
    if (first !== -1) return first;
  }
  return children.length;
}

// newPropStep
// The step that declares a new capacity prop: an int with a default and no
// setter=, after the last prop (else before the first bind, element or data).
//   capacity — the new prop's name and default
function newPropStep(capacity: Extract<CapacityChoice, { kind: 'new' }>): (cst: CstDocument) => TextEdit[] {
  return (cst) => {
    const api = apiOf(cst);
    const prop = fragment('prop', [['name', capacity.prop.trim()], ['type', 'int'], ['default', capacity.default.trim()]]);
    return api === undefined ? [] : insertElement(cst, api, afterLast(api, ['prop'], ['bind', 'element', 'data']), prop);
  };
}

// capacityValue
// What `capacity=` holds for a choice; undefined writes none.
function capacityValue(capacity: CapacityChoice): string | undefined {
  return capacity.kind === 'none' ? undefined : capacity.prop.trim();
}

/**
 * @brief The text edits one data-table action makes to the manifest.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The action; an add or capacity is assumed to have passed dataRefusal().
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing or names a row the text no longer has.
 */
export function dataEdits(text: string, file: string, action: DataAction): TextEdit[] {
  const { cst } = parseCst(text, file);
  const api = apiOf(cst);
  const blocks = declared(cst, 'data');
  if (api === undefined) return [];
  switch (action.kind) {
    case 'add': {
      // --- The capacity prop, if new, then the block after the last <data> ---
      const capacity = action.capacity;
      const steps: ((cst: CstDocument) => TextEdit[])[] = capacity.kind === 'new' ? [newPropStep(capacity)] : [];
      steps.push((current) => {
        const target = apiOf(current);
        if (target === undefined) return [];
        const block = fragment('data', [
          ['name', action.name.trim()],
          ['access', action.access.trim()],
          ['capacity', capacityValue(capacity)],
          ['help', action.help === undefined || action.help.trim() === '' ? undefined : action.help.trim()],
        ]);
        return insertElement(current, target, afterLast(target, ['data', 'element', 'bind', 'prop']), block);
      });
      return composed(text, file, steps);
    }
    case 'remove': {
      const data = blocks[action.index];
      return data === undefined ? [] : removeElement(cst, data);
    }
    case 'set': {
      const data = blocks[action.index];
      const value = action.value?.trim();
      if (data === undefined || (action.attribute !== 'help' && (value === undefined || value === ''))) return [];
      return setOrInsert(cst, data, action.attribute, value === '' ? undefined : value);
    }
    case 'capacity': {
      // --- The new prop, if any, then the attribute on the block, found again ---
      const capacity = action.capacity;
      if (blocks[action.index] === undefined) return [];
      const setCapacity = (current: CstDocument): TextEdit[] => {
        const data = declared(current, 'data')[action.index];
        return data === undefined ? [] : setOrInsert(current, data, 'capacity', capacityValue(capacity));
      };
      return composed(text, file, capacity.kind === 'new' ? [newPropStep(capacity), setCapacity] : [setCapacity]);
    }
    case 'add-field': {
      const data = blocks[action.index];
      if (data === undefined) return [];
      const fields = within(data, 'field');
      const name = freeName('field', fields.map((field) => attributeOf(field, 'name') ?? ''));
      return insertElement(cst, data, childElements(data).length, fragment('field', [['name', name], ['type', 'string'], ['max_len', NEW_FIELD_MAX_LEN]]));
    }
    case 'remove-field': {
      const field = within(blocks[action.index], 'field')[action.field];
      return field === undefined ? [] : removeElement(cst, field);
    }
    case 'set-field': {
      const field = within(blocks[action.index], 'field')[action.field];
      const value = action.value?.trim();
      if (field === undefined) return [];
      if (action.attribute === 'name' || action.attribute === 'type') {
        if (value === undefined || value === '') return [];
        return action.attribute === 'type' ? retyped(cst, field, value) : setOrInsert(cst, field, 'name', value);
      }
      return setOrInsert(cst, field, action.attribute, value === '' ? undefined : value);
    }
  }
}

/**
 * @brief The text edits one static-child-table action makes to the manifest.
 *
 * @param text   The manifest's current text.
 * @param file   Its project path.
 * @param action The action; an add is assumed to have passed elementAddRefusal().
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing or names a row the text no longer has.
 */
export function elementEdits(text: string, file: string, action: ElementAction): TextEdit[] {
  const { cst } = parseCst(text, file);
  const api = apiOf(cst);
  const kinds = declared(cst, 'element');
  if (api === undefined) return [];
  switch (action.kind) {
    case 'add': {
      // After the last <element>, else before the first <data>, else last.
      const block = fragment('element', [
        ['name', action.name.trim()],
        ['access', action.access.trim()],
        ['help', action.help === undefined || action.help.trim() === '' ? undefined : action.help.trim()],
      ]);
      return insertElement(cst, api, afterLast(api, ['element'], ['data']), block);
    }
    case 'remove': {
      const element = kinds[action.index];
      return element === undefined ? [] : removeElement(cst, element);
    }
    case 'set': {
      const element = kinds[action.index];
      const value = action.value?.trim();
      if (element === undefined || (action.attribute !== 'help' && (value === undefined || value === ''))) return [];
      return setOrInsert(cst, element, action.attribute, value === '' ? undefined : value);
    }
    case 'add-arg': {
      const element = kinds[action.index];
      if (element === undefined) return [];
      const name = freeName('arg', within(element, 'arg').map((arg) => attributeOf(arg, 'name') ?? ''));
      return insertElement(cst, element, childElements(element).length, fragment('arg', [['name', name], ['type', 'int']]));
    }
    case 'remove-arg': {
      const arg = within(kinds[action.index], 'arg')[action.arg];
      return arg === undefined ? [] : removeElement(cst, arg);
    }
    case 'set-arg': {
      const arg = within(kinds[action.index], 'arg')[action.arg];
      const value = action.value?.trim();
      if (arg === undefined) return [];
      if (action.attribute === 'name' || action.attribute === 'type') {
        if (value === undefined || value === '') return [];
        return action.attribute === 'type' ? retyped(cst, arg, value) : setOrInsert(cst, arg, 'name', value);
      }
      return setOrInsert(cst, arg, action.attribute, value === '' ? undefined : value);
    }
  }
}
