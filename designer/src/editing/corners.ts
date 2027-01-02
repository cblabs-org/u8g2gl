/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/corners.ts
 * Purpose: The corners of a shape that lists them in one attribute (a
 *          polygon), as the canvas and the property panel edit them: where
 *          they are drawn, the handles on its edges that add one, and what
 *          adding, removing, moving or setting one writes.
 * Description: Which elements these are comes from the manifest, a prop of
 *              `type="points"`, never a list of tags ([D-17]). How the list is
 *              spelled is the core's (`schema/points.ts`).
 *
 *              Each coordinate of a corner is a term of its own, under a name
 *              no attribute has (`points[2].x`), so a drag, a resize and a
 *              resize from the middle plan it as they plan a triangle's `x2`;
 *              `termEdits()` gathers a list's terms into one rewritten value.
 *
 *              AN EDGE'S HANDLE sits at its middle, where dragging it adds a
 *              corner. On an edge that runs along the box the middle is also
 *              where the box's own side handle is, so there it sits a third
 *              of the way along instead, and both can be reached.
 *
 * Exports:
 * - EdgeHandle:       A handle that adds a corner, and the corner it goes after
 * - CornerAction:     One action on the list, as the panel asks for it
 * - cornerAttribute(): The attribute an element lists its corners in
 * - cornerPoints():   The corners, where they are drawn
 * - cornerTerm():     One coordinate of a corner as a term a drag may rewrite
 * - edgeHandles():    The handles on the edges, at a zoom
 * - editCorners():    The list after an action
 * - cornerEdits():    The same, as edits to an element of a document
 */

import { replaceAttributeValue, type CstDocument, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { cornersOf, MAX_CORNERS, MIN_CORNERS, rewritePoints, writePoints, type Corner } from '@u8g2gl/core/schema/points.js';
import { AXIS_ATTRIBUTES, findElement, type Axis, type AxisTerm } from './placement-rules';

/** A handle on an edge, in device pixels, and the corner the edge starts from. */
export interface EdgeHandle {
  readonly after: number;
  readonly x: number;
  readonly y: number;
}

/** One action on a shape's corners. */
export type CornerAction =
  /** A new corner after the one at `after`: where given, else halfway to the next. */
  | { readonly kind: 'add'; readonly after: number; readonly at?: Corner }
  | { readonly kind: 'remove'; readonly index: number }
  | { readonly kind: 'move'; readonly index: number; readonly by: -1 | 1 }
  | { readonly kind: 'set'; readonly index: number; readonly corner: Corner };

/** Screen pixels apart two handles must be to be told apart and grabbed. */
const HANDLE_ROOM = 11;

/** @brief The attribute an element lists its corners in; undefined for one that lists none. */
export function cornerAttribute(placement: Placement | undefined): string | undefined {
  return placement?.manifest.api.props.find((prop) => prop.type === 'points')?.name;
}

/**
 * @brief A shape's corners where they are drawn, in device pixels.
 *
 * @param placement Where the element was drawn; undefined if not drawn.
 * @return The corners in order; empty for an element that lists none, or whose
 *         position the canvas does not know.
 */
export function cornerPoints(placement: Placement | undefined): { readonly x: number; readonly y: number }[] {
  const attribute = cornerAttribute(placement);
  const x = placement?.absolute.geometry.x?.value;
  const y = placement?.absolute.geometry.y?.value;
  if (placement === undefined || attribute === undefined || x === undefined || y === undefined) return [];
  const written = placement.absolute.node.attributes[attribute];
  const corners = typeof written === 'string' ? cornersOf(written) : undefined;
  return (corners ?? []).map((corner) => ({ x: x + corner.x, y: y + corner.y }));
}

/**
 * @brief One coordinate of a corner, as a term a drag may rewrite.
 *
 * @param element   The element, in the text the gesture starts from.
 * @param attribute The attribute that lists its corners.
 * @param index     The corner.
 * @param axis      Which of its coordinates.
 * @return The term, or why the canvas cannot rewrite the list; undefined when
 *         there is no such corner.
 */
export function cornerTerm(element: CstElement, attribute: string, index: number, axis: Axis): AxisTerm | string | undefined {
  const value = element.attributes.find((attr) => attr.name === attribute)?.value;
  if (value === undefined) return `${attribute} is not written on <${element.name}>`;
  const corners = cornersOf(value);
  if (corners === undefined) return value.startsWith('$') ? `${attribute} is taken from \`${value}\`` : `${attribute} has a mistake in it`;
  const part = AXIS_ATTRIBUTES[axis].start;
  const corner = corners[index];
  if (corner === undefined) return undefined;
  return { attribute: `${attribute}[${index}].${part}`, from: corner[part], sign: 1, inserted: false, corner: { attribute, index, part } };
}

/**
 * @brief The handles on a shape's edges, which add a corner when dragged.
 *
 * @param points The corners in device pixels, in order.
 * @param scale  Screen pixels per device pixel: an edge too short on the
 *               screen for a handle between its corners has none.
 * @return The handles, each on a whole device pixel; empty for a shape with as
 *         many corners as it can have.
 */
export function edgeHandles(points: readonly { readonly x: number; readonly y: number }[], scale: number): EdgeHandle[] {
  if (points.length < MIN_CORNERS || points.length >= MAX_CORNERS) return [];

  // --- Step 1: The middles of the box's sides, where its own handles are ---
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sides = [
    { x: (left + right) / 2, y: top },
    { x: (left + right) / 2, y: bottom },
    { x: left, y: (top + bottom) / 2 },
    { x: right, y: (top + bottom) / 2 },
  ];

  // --- Step 2: Each edge's middle, or a third of the way along where a side's handle has it ---
  const handles: EdgeHandle[] = [];
  for (const [after, from] of points.entries()) {
    const to = points[(after + 1) % points.length] ?? from;
    if (Math.hypot(to.x - from.x, to.y - from.y) * scale < 3 * HANDLE_ROOM) continue;
    const along = (share: number): { x: number; y: number } => ({ x: Math.round(from.x + (to.x - from.x) * share), y: Math.round(from.y + (to.y - from.y) * share) });
    const middle = along(1 / 2);
    const taken = sides.some((side) => Math.hypot(side.x - middle.x, side.y - middle.y) * scale < HANDLE_ROOM);
    handles.push({ after, ...(taken ? along(1 / 3) : middle) });
  }
  return handles;
}

/**
 * @brief The corner list after an action.
 *
 * @param text   The list as it is written.
 * @param action The action.
 * @return The text to write; the same text when the action cannot be done: a
 *         corner too many or too few, one that is not there, or a list with a
 *         mistake in it.
 */
export function editCorners(text: string, action: CornerAction): string {
  const before = cornersOf(text);
  if (before === undefined) return text;
  const corners = [...before];
  switch (action.kind) {
    case 'add': {
      const from = corners[action.after];
      const to = corners[(action.after + 1) % corners.length];
      if (from === undefined || to === undefined || corners.length >= MAX_CORNERS) return text;
      corners.splice(action.after + 1, 0, action.at ?? { x: Math.round((from.x + to.x) / 2), y: Math.round((from.y + to.y) / 2) });
      return writePoints(corners);
    }
    case 'remove':
      if (corners[action.index] === undefined || corners.length <= MIN_CORNERS) return text;
      corners.splice(action.index, 1);
      return writePoints(corners);
    case 'move': {
      const to = action.index + action.by;
      const [moved] = to < 0 || to >= corners.length ? [] : corners.splice(action.index, 1);
      if (moved === undefined) return text;
      corners.splice(to, 0, moved);
      return rewritePoints(text, corners);
    }
    case 'set':
      if (corners[action.index] === undefined) return text;
      corners[action.index] = action.corner;
      return rewritePoints(text, corners);
  }
}

/**
 * @brief An action on a shape's corners, as edits to its document.
 *
 * @param cst       The current text's CST.
 * @param name      The element's name.
 * @param attribute The attribute that lists its corners.
 * @param action    The action.
 * @return The edits; none when nothing changes.
 */
export function cornerEdits(cst: CstDocument, name: string, attribute: string, action: CornerAction): TextEdit[] {
  const attr = findElement(cst, name)?.attributes.find((candidate) => candidate.name === attribute);
  if (attr?.value === undefined) return [];
  const after = editCorners(attr.value, action);
  return after === attr.value ? [] : replaceAttributeValue(attr, after);
}
