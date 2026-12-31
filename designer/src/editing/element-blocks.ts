/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/element-blocks.ts
 * Purpose: Moving an element's text as its author would: with the comments
 *          that are about it, its own layout kept, and nothing round it
 *          changed. What order, group, ungroup and a drag in the element tree
 *          are written with.
 * Description: An element's {@link Block} is the element, a comment after it on
 *              its line, and each comment on lines of its own directly above it.
 *              A comment with a blank line below it belongs to no element, so
 *              it stays. Elements that share a line have no such lines to move:
 *              reordering them swaps the elements themselves, in place.
 *
 *              Each function answers with the whole new text, and
 *              {@link minimalEdit} turns two texts into the one edit between
 *              them, so a command of several steps is still one change.
 *
 * Exports:
 * - Block:           An element's text, with what travels with it
 * - drawnChildren(): An element's children that are drawn, and so have an order
 * - viewOf():        The `<view>` whose elements the canvas shows
 * - topInView():     The selected elements in the view, none inside another
 * - blocksOf():      Each child element's block
 * - reorderText():   A container's elements in another order
 * - blockFragment(): A block as `insertBlocks` takes it
 * - insertBlocks():  Insert elements' text among a container's elements
 * - removeBlock():   Remove an element with what travels with it
 * - minimalEdit():   The one edit from a text to another
 */

import { insertElement, removeElement, type CstDocument, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import { elementScope } from '../documents/element-scope';
import { childElements, topSelected, unindentedText, type Placed } from './structure-edits';

/** An element's text, with the comments that travel with it. */
export interface Block {
  readonly element: CstElement;
  readonly start: number;
  readonly end: number;
  /** True when it is whole lines, from the first's start to after the last's break. */
  readonly ownLines: boolean;
}

/** The tag that lists a view's focus ring: in the `<view>`, but no element of it. */
const FOCUS_RING = 'focus_ring';

/** @brief An element's children that are drawn, and so have an order: no focus ring, style, condition or event. */
export function drawnChildren(element: CstElement): CstElement[] {
  return childElements(element).filter((child) => child.name !== FOCUS_RING);
}

/**
 * @brief The `<view>` whose elements the canvas shows.
 *
 * @param cst A screen or a widget's manifest.
 */
export function viewOf(cst: CstDocument): CstElement | undefined {
  const scope = elementScope(cst.root);
  return scope?.name === 'view' ? scope : scope?.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'view');
}

/**
 * @brief The selected elements in the view, in document order, without any
 *        inside another of them. Unlike `topSelected()`, never a `<focus>` that
 *        lists one in the focus ring, nor a style or an event with its name.
 *
 * @param cst   The document.
 * @param names The selected names.
 */
export function topInView(cst: CstDocument, names: readonly string[]): Placed[] {
  const view = viewOf(cst);
  if (view === undefined) return [];
  return topSelected(cst, names).filter(({ element, parent }) => element.start >= view.start && element.end <= view.end && parent.name !== FOCUS_RING && drawnChildren(parent).includes(element));
}

// lineStart
// Where the line holding `offset` starts.
function lineStart(text: string, offset: number): number {
  return text.lastIndexOf('\n', offset - 1) + 1;
}

// indentOf
// The spaces and tabs the line holding `offset` starts with.
function indentOf(text: string, offset: number): string {
  return /^[ \t]*/.exec(text.slice(lineStart(text, offset)))?.[0] ?? '';
}

// blank
// Whether a stretch of text is only spaces and tabs.
function blank(text: string): boolean {
  return /^[ \t]*$/.test(text);
}

/**
 * @brief Each child element's block, in document order.
 *
 * @param text   The document.
 * @param parent The container.
 */
export function blocksOf(text: string, parent: CstElement): Block[] {
  return drawnChildren(parent).map((element) => {
    const index = parent.children.indexOf(element);
    const before = parent.children.slice(0, index).filter((node) => node.kind !== 'whitespace');
    const next = parent.children.slice(index + 1).find((node) => node.kind !== 'whitespace');

    // --- Step 1: A comment after it on its line ---
    let end = element.end;
    if (next?.kind === 'comment' && blank(text.slice(end, next.start)) && !text.slice(next.start, next.end).includes('\n')) end = next.end;
    const eol = /^[ \t]*(\r\n|\n)/.exec(text.slice(end));
    if (eol === null || !blank(text.slice(lineStart(text, element.start), element.start))) {
      return { element, start: element.start, end: element.end, ownLines: false };
    }

    // --- Step 2: Comments on their own lines directly above, nearest first ---
    let start = lineStart(text, element.start);
    for (let node = before.pop(); node?.kind === 'comment'; node = before.pop()) {
      const own = lineStart(text, node.start);
      if (!/^[ \t]*\r?\n$/.test(text.slice(node.end, start)) || !blank(text.slice(own, node.start))) break;
      start = own;
    }
    return { element, start, end: end + eol[0].length, ownLines: true };
  });
}

/**
 * @brief A container's elements in another order.
 *
 * Blank lines and comments that belong to no element stay beside the elements
 * that did not move.
 *
 * @param text   The document.
 * @param parent The container.
 * @param order  All its elements, in the order wanted.
 * @param moved  Those the author moved; the rest keep their relative order.
 * @return The new text; the same when the order is as it was.
 */
export function reorderText(text: string, parent: CstElement, order: readonly CstElement[], moved: ReadonlySet<CstElement>): string {
  // --- Step 1: The stretch that changes ---
  const blocks = blocksOf(text, parent);
  const low = blocks.findIndex((block, i) => block.element !== order[i]);
  if (low < 0) return text;
  let high = blocks.length - 1;
  while (blocks[high]?.element === order[high]) high -= 1;
  const span = blocks.slice(low, high + 1);
  const wanted = order.slice(low, high + 1);
  const from = span[0]!.start;
  const to = span[span.length - 1]!.end;

  // --- Step 2: Elements sharing a line swap in place ---
  if (span.some((block) => !block.ownLines)) {
    let swapped = '';
    let at = span[0]!.element.start;
    span.forEach(({ element }, i) => {
      const other = wanted[i]!;
      swapped += text.slice(at, element.start) + text.slice(other.start, other.end);
      at = element.end;
    });
    return text.slice(0, span[0]!.element.start) + swapped + text.slice(at);
  }

  // --- Step 3: Whole lines: each moved block goes beside the one it passed ---
  const blockOf = new Map(span.map((block) => [block.element, text.slice(block.start, block.end)]));
  const before = new Map<CstElement, string>();
  const after = new Map<CstElement, string>();
  wanted.forEach((element, i) => {
    if (!moved.has(element)) return;
    const previous = wanted.slice(0, i).findLast((other) => !moved.has(other));
    const next = wanted.slice(i).find((other) => !moved.has(other));
    const down = i > span.findIndex((block) => block.element === element);
    const own = blockOf.get(element) ?? '';
    if (previous !== undefined && (down || next === undefined)) after.set(previous, (after.get(previous) ?? '') + own);
    else if (next !== undefined) before.set(next, (before.get(next) ?? '') + own);
  });
  let rebuilt = '';
  let at = from;
  for (const { element, start, end } of span) {
    rebuilt += text.slice(at, start);
    if (!moved.has(element)) rebuilt += (before.get(element) ?? '') + text.slice(start, end) + (after.get(element) ?? '');
    at = end;
  }
  return text.slice(0, from) + rebuilt + text.slice(to);
}

/**
 * @brief A block's text as `insertBlocks` takes it: no indentation of its own,
 *        and no last line break.
 */
export function blockFragment(text: string, block: Block): string {
  if (!block.ownLines) return unindentedText(text, block.element);
  const indent = indentOf(text, block.element.start);
  return text
    .slice(block.start, block.end)
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()))
    .join('\n');
}

/**
 * @brief The edits that put elements' text among a container's elements.
 *
 * @param cst      The document.
 * @param parent   The container.
 * @param index    How many of its elements come before them.
 * @param fragment Their text, unindented, lines ending in `\n`.
 */
export function insertBlocks(cst: CstDocument, parent: CstElement, index: number, fragment: string): TextEdit[] {
  const { text } = cst;
  const blocks = blocksOf(text, parent);
  // After the one before it rather than before the one after, so it stays with
  // the elements it follows when a blank line comes next.
  const beside = blocks[index - 1] ?? blocks[0];
  if (beside?.ownLines !== true) {
    // The CST counts every child tag, a style or an event included.
    const all = parent.children.filter((child) => child.kind === 'element');
    return insertElement(cst, parent, beside === undefined ? all.length : all.indexOf(beside.element) + (index > 0 ? 1 : 0), fragment);
  }
  const at = index > 0 ? beside.end : beside.start;
  const indent = indentOf(text, beside.element.start);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = fragment.split('\n').map((line) => (line === '' ? '' : indent + line) + eol);
  return [{ start: at, end: at, text: lines.join('') }];
}

/** @brief The edits that remove an element with what travels with it. */
export function removeBlock(cst: CstDocument, block: Block): TextEdit[] {
  return block.ownLines ? [{ start: block.start, end: block.end, text: '' }] : removeElement(cst, block.element);
}

/**
 * @brief The one edit that turns a text into another; none when they are the same.
 *
 * @param before The text now.
 * @param after  The text wanted.
 */
export function minimalEdit(before: string, after: string): TextEdit[] {
  if (before === after) return [];
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start += 1;
  let kept = 0;
  while (kept < shorter - start && before[before.length - 1 - kept] === after[after.length - 1 - kept]) kept += 1;
  // Never between a CR and its LF, which the editor takes for one character.
  if (start > 0 && before[start - 1] === '\r') start -= 1;
  if (kept > 0 && before[before.length - kept] === '\n') kept -= 1;
  return [{ start, end: before.length - kept, text: after.slice(start, after.length - kept) }];
}
