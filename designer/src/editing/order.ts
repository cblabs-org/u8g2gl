/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/order.ts
 * Purpose: Which element is drawn over which (ui_spec §8). The order is the
 *          XML's, a later element over an earlier one, so changing it moves the
 *          selected elements' text among the others of their container.
 * Description: One step is one row of the Explorer's tree, whether or not the
 *              two elements overlap, so the tree always shows what happened. An
 *              element with no name has no row, so a step passes over it.
 *              Several selected elements each take the step and keep their own
 *              order; those already at the end stay there.
 *
 * Exports:
 * - OrderCommand:  Forward, backward, to the front, to the back
 * - orderText():   The text with the selected elements moved
 * - placeText():   The text with elements at a place in their own container
 */

import { parseCst, type CstElement } from '@u8g2gl/core/cst/index.js';
import { drawnChildren, reorderText, topInView, viewOf } from './element-blocks';
import { findElement } from './placement-rules';

/** Where the selected elements go. */
export type OrderCommand = 'forward' | 'backward' | 'front' | 'back';

// forward
// A list with each selected element past the next one that has a row.
//   list     — the container's elements, back to front
//   selected — those that move
function forward(list: readonly CstElement[], selected: ReadonlySet<CstElement>): CstElement[] {
  const order = [...list];
  for (let i = order.length - 1; i >= 0; i--) {
    const element = order[i]!;
    if (!selected.has(element)) continue;
    let to = i + 1;
    while (to < order.length && !order[to]!.attributes.some((attr) => attr.name === 'name')) to += 1;
    if (to >= order.length || selected.has(order[to]!)) continue;
    order.splice(i, 1);
    order.splice(to, 0, element);
  }
  return order;
}

/**
 * @brief The document with the selected elements moved among their neighbours.
 *
 * @param text    The document.
 * @param names   The selected names.
 * @param command Where they go.
 * @return The new text; the same when none can go further.
 */
export function orderText(text: string, names: readonly string[], command: OrderCommand): string {
  let now = text;
  // One container at a time, parsed afresh, since each moves the next one's text.
  const parents = new Set(topInView(parseCst(text, '').cst, names).map(({ parent }) => parent.start));
  for (let group = 0; group < parents.size; group++) {
    const placed = topInView(parseCst(now, '').cst, names);
    const parent = [...new Set(placed.map((one) => one.parent))][group];
    if (parent === undefined) break;
    const selected = new Set(placed.filter((one) => one.parent === parent).map(({ element }) => element));
    const list = drawnChildren(parent);
    const rest = list.filter((element) => !selected.has(element));
    const order =
      command === 'front'
        ? [...rest, ...selected]
        : command === 'back'
          ? [...selected, ...rest]
          : command === 'forward'
            ? forward(list, selected)
            : forward([...list].reverse(), selected).reverse();
    now = reorderText(now, parent, order, selected);
  }
  return now;
}

/**
 * @brief The document with elements moved to a place among their neighbours,
 *        as a drag in the element tree asks.
 *
 * @param text      The document.
 * @param names     The elements.
 * @param container The name of the container they go in; undefined for the `<view>`.
 * @param before    The element they go before; undefined for last.
 * @return The new text; undefined when any of them is in another container.
 */
export function placeText(text: string, names: readonly string[], container: string | undefined, before: string | undefined): string | undefined {
  const { cst } = parseCst(text, '');
  const placed = topInView(cst, names);
  const target = container === undefined ? viewOf(cst) : findElement(cst, container);
  if (target === undefined || placed.length === 0 || placed.some(({ parent }) => parent !== target)) return undefined;
  const moved = new Set(placed.map(({ element }) => element));
  const list = drawnChildren(target);
  const named = list.findIndex((element) => element.attributes.some((attr) => attr.name === 'name' && attr.value === before));
  const at = named < 0 ? list.length : named;
  const stay = (element: CstElement): boolean => !moved.has(element);
  return reorderText(text, target, [...list.slice(0, at).filter(stay), ...moved, ...list.slice(at).filter(stay)], moved);
}
