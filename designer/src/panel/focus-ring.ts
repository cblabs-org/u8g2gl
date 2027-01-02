/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/focus-ring.ts
 * Purpose: A screen's focus ring (§12.2) as the property panel edits it: an
 *          ordered list the author adds to, removes from and reorders, with
 *          `wrap`. Membership is opt-in and author-curated (§12.2): the ring is
 *          exactly the `<focus name>` entries written, in their order, and this
 *          module never adds one the author did not choose. As everywhere in
 *          the panel, each change is the smallest text edit, computed from the
 *          screen's current text.
 * Description: `focusRingOf()` reads the ring from the screen's CST — under its
 *              `<view>`, or directly under `<screen>`, where the parser also
 *              accepts one — and the named elements written in the screen
 *              that are not members yet, which is all an add may offer.
 *              `focusRingEdits()` turns an action into CST edits: adding the
 *              first member writes the ring at the end of `<view>`; removing
 *              the last removes it, since an empty ring and no ring mean the
 *              same (the screen ignores input). Pure, so it is tested without a
 *              browser; the controller lands the edits as one undo stop.
 *
 * Exports:
 * - FocusRingView:   The ring as written, and what may be added to it
 * - FocusRingEdit:   An action
 * - focusRingOf():   Read the ring of a screen
 * - focusRingEdits(): The text edits one action makes
 * - isControl():      Whether an element is one input is for, which joins the ring when dropped
 * - controlsLeftOut(): A screen's controls that are not in its ring
 * - withRingMembers(): The text with names added to the ring, at its end
 * - withControlsJoined(): An insert's edits, its controls joining the ring
 * - withoutRingMembers(): The text with names taken out of the ring
 * - ringMembers():    The names in the ring
 * - focusPositions(): Each member's 1-based position, for the Explorer's marker
 */

import {
  applyEdits,
  indentStep,
  insertAttribute,
  insertElement,
  parseCst,
  removeElement,
  replaceAttributeValue,
  type CstDocument,
  type CstElement,
  type TextEdit,
} from '@u8g2gl/core/cst/index.js';
import { minimalEdit } from '../editing/element-blocks';
import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';

/** A screen's ring as written, and what an add may offer. */
export interface FocusRingView {
  /** Whether the screen declares a `<focus_ring>` at all. */
  readonly exists: boolean;
  /** `wrap` as the parser reads it: true unless written `false`. */
  readonly wrap: boolean;
  /** The members' names, in the ring's order; an entry with no name is ''. */
  readonly members: readonly string[];
  /** Each member's `<focus>` in the text, half-open: what its problems are found by. */
  readonly ranges: ReadonlyArray<{ readonly start: number; readonly end: number }>;
  /** Named elements written in the screen and not in the ring, in document order. */
  readonly candidates: readonly string[];
}

/**
 * @brief Whether an element is a control: a built-in filed under Controls,
 *        which input is for. One dropped on a screen joins the focus ring.
 *
 * @param manifests The project's manifests.
 * @param tag       The element's tag.
 */
export function isControl(manifests: ManifestRegistry, tag: string): boolean {
  const manifest = manifests.get(tag);
  return manifest !== undefined && manifest.origin !== 'project' && manifest.api.category === 'Controls';
}

/** An action on the ring. */
export type FocusRingEdit =
  | { readonly kind: 'add'; readonly name: string }
  | { readonly kind: 'remove'; readonly row: number }
  | { readonly kind: 'move'; readonly row: number; readonly by: -1 | 1 }
  | { readonly kind: 'wrap'; readonly wrap: boolean };

// childElements
function childElements(element: CstElement): CstElement[] {
  return element.children.filter((child): child is CstElement => child.kind === 'element');
}

// viewOf
// The screen's `<view>`, where its elements and its ring are written.
function viewOf(cst: CstDocument): CstElement | undefined {
  return cst.root === undefined ? undefined : childElements(cst.root).find((child) => child.name === 'view');
}

// ringOf
// The screen's `<focus_ring>`, in its `<view>`.
function ringOf(cst: CstDocument): CstElement | undefined {
  const view = viewOf(cst);
  return view === undefined ? undefined : childElements(view).find((child) => child.name === 'focus_ring');
}

// entriesOf
// The ring's `<focus>` entries, in order.
function entriesOf(ring: CstElement): CstElement[] {
  return childElements(ring).filter((child) => child.name === 'focus');
}

// nameOf
function nameOf(element: CstElement): string {
  return element.attributes.find((attribute) => attribute.name === 'name')?.value ?? '';
}

// writtenElements
// The named elements written in a view, depth first: those whose tag is an
// element (`isElement`), so a `<style>`, an event or a binding is never one.
//   view      — the screen's view
//   isElement — whether a tag names an element
//   wanted    — whether an element of a tag is listed; every one, unless given
function writtenElements(view: CstElement, isElement: (tag: string) => boolean, wanted: (tag: string) => boolean = () => true): string[] {
  const names: string[] = [];
  const visit = (element: CstElement): void => {
    for (const child of childElements(element)) {
      if (!isElement(child.name)) continue;
      const name = nameOf(child);
      if (name !== '' && !names.includes(name) && wanted(child.name)) names.push(name);
      visit(child);
    }
  };
  visit(view);
  return names;
}

/**
 * @brief The ring of one screen, and the elements an add may offer.
 *
 * @param cst       The screen's current CST.
 * @param isElement Whether a tag names an element (the manifest registry's `has`).
 */
export function focusRingOf(cst: CstDocument, isElement: (tag: string) => boolean): FocusRingView {
  const ring = ringOf(cst);
  const entries = ring === undefined ? [] : entriesOf(ring);
  const members = entries.map(nameOf);
  const view = viewOf(cst);
  const written = view === undefined ? [] : writtenElements(view, isElement);
  const wrapAttribute = ring?.attributes.find((attribute) => attribute.name === 'wrap')?.value;
  return {
    exists: ring !== undefined,
    wrap: wrapAttribute === undefined ? true : wrapAttribute !== 'false',
    members,
    ranges: entries.map((entry) => ({ start: entry.start, end: entry.end })),
    candidates: written.filter((name) => !members.includes(name)),
  };
}

/**
 * @brief The named controls written in a screen and not in its ring, in
 *        document order.
 *
 * @param text      The screen's current text.
 * @param file      Its project path.
 * @param manifests The project's manifests.
 */
export function controlsLeftOut(text: string, file: string, manifests: ManifestRegistry): string[] {
  const { cst } = parseCst(text, file);
  const members = ringMembers(text, file);
  const view = viewOf(cst);
  const names = view === undefined ? [] : writtenElements(view, (tag) => manifests.has(tag), (tag) => isControl(manifests, tag));
  return names.filter((name) => !members.includes(name));
}

/**
 * @brief A screen's text with names added at the end of its focus ring, which
 *        is written if it has none.
 *
 * @param text  The screen's text.
 * @param file  Its project path.
 * @param names The elements to add, in order; one already there is left alone.
 */
export function withRingMembers(text: string, file: string, names: readonly string[]): string {
  return names.reduce((now, name) => applyEdits(now, focusRingEdits(now, file, { kind: 'add', name })), text);
}

/**
 * @brief The edits that add elements to a screen, with each control among them
 *        joining the focus ring, or input would never reach it (ui_spec §9.6).
 *
 * @param text      The text the edits are for.
 * @param file      Its project path.
 * @param edits     The edits that add the elements.
 * @param manifests The project's manifests.
 * @param also      Names that join too if they are then on the screen: what a
 *                  cut took out of the ring.
 * @return The edits as given when nothing joins; otherwise one that does both,
 *         so that one undo takes back both.
 */
export function withControlsJoined(text: string, file: string, edits: readonly TextEdit[], manifests: ManifestRegistry, also: readonly string[] = []): readonly TextEdit[] {
  // A widget's own view has no focus ring.
  if (edits.length === 0 || parseCst(text, file).cst.root?.name !== 'screen') return edits;
  const added = applyEdits(text, edits);
  const view = viewOf(parseCst(added, file).cst);
  const written = view === undefined ? [] : writtenElements(view, (tag) => manifests.has(tag));
  const before = new Set(controlsLeftOut(text, file, manifests));
  const joining = controlsLeftOut(added, file, manifests).filter((name) => !before.has(name));
  for (const name of also) if (written.includes(name) && !joining.includes(name)) joining.push(name);
  return joining.length === 0 ? edits : minimalEdit(text, withRingMembers(added, file, joining));
}

/**
 * @brief A screen's text without some names in its focus ring, which goes with
 *        its last one.
 *
 * @param text  The screen's text.
 * @param file  Its project path.
 * @param names The elements that are to leave it.
 */
export function withoutRingMembers(text: string, file: string, names: readonly string[]): string {
  let now = text;
  for (const name of names) {
    const row = ringMembers(now, file).indexOf(name);
    if (row >= 0) now = applyEdits(now, focusRingEdits(now, file, { kind: 'remove', row }));
  }
  return now;
}

/** @brief The names in a screen's focus ring, in its order; none when it has no ring. */
export function ringMembers(text: string, file: string): readonly string[] {
  return focusRingOf(parseCst(text, file).cst, () => false)?.members ?? [];
}

/**
 * @brief Each ring member's 1-based position, by name: what the Explorer's
 *        marker shows. A name listed twice keeps its first position.
 *
 * @param text The screen's current text.
 * @param file Its project path.
 */
export function focusPositions(text: string, file: string): ReadonlyMap<string, number> {
  const { cst } = parseCst(text, file);
  const ring = ringOf(cst);
  const positions = new Map<string, number>();
  (ring === undefined ? [] : entriesOf(ring)).forEach((entry, index) => {
    const name = nameOf(entry);
    if (name !== '' && !positions.has(name)) positions.set(name, index + 1);
  });
  return positions;
}

// escapeAttribute
function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

/**
 * @brief The text edits one ring action makes.
 *
 * @param text   The screen's current text.
 * @param file   Its project path.
 * @param action The action.
 * @return Non-overlapping edits in the coordinates of `text`; empty when the
 *         action changes nothing or names a row the text no longer has.
 */
export function focusRingEdits(text: string, file: string, action: FocusRingEdit): TextEdit[] {
  // --- Step 1: The ring and its entries, as the text is now ---
  const { cst } = parseCst(text, file);
  const ring = ringOf(cst);
  const entries = ring === undefined ? [] : entriesOf(ring);

  // --- Step 2: The action ---
  switch (action.kind) {
    case 'add': {
      if (action.name === '' || entries.some((entry) => nameOf(entry) === action.name)) return [];
      const entry = `<focus name="${escapeAttribute(action.name)}" />`;
      if (ring !== undefined) {
        return insertElement(cst, ring, childElements(ring).length, entry);
      }
      // The first member writes the ring, last in the view, wrapping as the
      // parser's default does, indented with the document's own step and,
      // after the view's elements, set off from them by a blank line, as a
      // ring is written by hand.
      const view = viewOf(cst);
      if (view === undefined) return [];
      const edits = insertElement(cst, view, childElements(view).length, `<focus_ring wrap="true">\n${indentStep(cst)}${entry}\n</focus_ring>`);
      const [first, ...rest] = edits;
      const eol = cst.text.includes('\r\n') ? '\r\n' : '\n';
      return childElements(view).length === 0 || first === undefined || !first.text.endsWith(eol)
        ? edits
        : [{ ...first, text: `${eol}${first.text}` }, ...rest];
    }
    case 'remove': {
      const entry = entries[action.row];
      if (entry === undefined || ring === undefined) return [];
      // The last member takes the ring with it: an empty ring is no ring, and
      // so does the blank line an add set it off with.
      if (entries.length > 1) return removeElement(cst, entry);
      const [edit, ...rest] = removeElement(cst, ring);
      if (edit === undefined) return [];
      const before = /\r?\n[ \t]*\r?\n$/.exec(cst.text.slice(0, edit.start));
      const blank = before === null ? 0 : before[0].length - (before[0].match(/^\r?\n/)?.[0].length ?? 0);
      return [{ ...edit, start: edit.start - blank }, ...rest];
    }
    case 'move': {
      const a = entries[action.row];
      const b = entries[action.row + action.by];
      if (a === undefined || b === undefined) return [];
      const [first, second] = action.by < 0 ? [b, a] : [a, b];
      const textOf = (element: CstElement): string => cst.text.slice(element.start, element.end);
      return [
        { start: first.start, end: first.end, text: textOf(second) },
        { start: second.start, end: second.end, text: textOf(first) },
      ];
    }
    case 'wrap': {
      if (ring === undefined) return [];
      const value = action.wrap ? 'true' : 'false';
      const existing = ring.attributes.find((attribute) => attribute.name === 'wrap');
      if (existing === undefined) return insertAttribute(cst, ring, 'wrap', value);
      return existing.value === value ? [] : replaceAttributeValue(existing, value);
    }
  }
}
