/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/centre-resize.ts
 * Purpose: What dragging a handle with Alt writes (ui_spec §8): both edges of
 *          an axis move apart by the same whole number of pixels, so the
 *          element changes size about its middle.
 * Description: An ordinary resize moves one edge (`resize-rules.ts`,
 *              `shape-resize-rules.ts`). This one is made of two of them, the
 *              start edge out and the end edge out, so it writes the same
 *              attributes and refuses for the same reasons:
 *              - **a box** or a span: each attribute takes what the two edges
 *                ask of it together, so `width` grows by twice the edge's
 *                delta and `x` or `right` gives way by once;
 *              - **a line or triangle:** its points are scaled about the
 *                middle of the box round them;
 *              - **a circle, ellipse or arc:** its radius changes until the
 *                dragged edge is where the pointer is, and its centre stays.
 *                The centre is the shape's own, not its box's, so a gauge's
 *                arc grows round its pivot;
 *              - **an element centred by `hcenter` or `vcenter`:** its size
 *                alone. An ordinary resize refuses it, since moving one edge
 *                would move the middle.
 *
 * Exports:
 * - CentrePlan:       One element's plan
 * - planCentreResize(): Plan it, from the text the gesture starts from
 * - centreTerms():    What the plan writes at a growth
 * - centreRefusals(): Why an axis does not follow the pointer
 * - clampGrowth():    Keep a growth from collapsing the element
 */

import type { CstDocument, CstElement } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { isCentringOn, isRectangular } from '@u8g2gl/core/resolver/index.js';
import { AXIS_ATTRIBUTES, findElement, type Axis, type AxisPlan, type AxisTerm } from './placement-rules';
import { planCentredSize, type Handle } from './resize-rules';
import { planHandleResize, type ShapeAxis } from './shape-resize-rules';

/** An attribute and the delta it moves by. */
interface TermDelta {
  readonly term: AxisTerm;
  readonly delta: number;
}

/** One axis: what it writes when each edge moves out by `growth` pixels, or why it cannot. */
type CentreAxis = { readonly kind: 'grow'; readonly at: (growth: number) => readonly TermDelta[] } | { readonly kind: 'refused'; readonly reason: string };

/** One element's resize from its middle. */
export interface CentrePlan {
  readonly name: string;
  readonly horizontal: CentreAxis;
  readonly vertical: CentreAxis;
}

// together
// The terms of two edges' plans as one list: an attribute both write takes the
// sum of what they ask.
//   start, end — each edge's terms with its delta
function together(start: readonly TermDelta[], end: readonly TermDelta[]): TermDelta[] {
  const sums = start.map(({ term, delta }) => {
    const other = end.find((entry) => entry.term.attribute === term.attribute);
    // Two terms of one attribute may count in opposite directions.
    return { term, delta: delta + (other === undefined ? 0 : (other.delta * other.term.sign) / term.sign) };
  });
  return [...sums, ...end.filter(({ term }) => !start.some((entry) => entry.term.attribute === term.attribute))];
}

// boxAxis
// A box's or a span's axis, from its two edges' plans.
function boxAxis(start: AxisPlan, end: AxisPlan): CentreAxis {
  if (start.kind === 'refused') return start;
  if (end.kind === 'refused') return end;
  const by = (plan: typeof start, delta: number): TermDelta[] => plan.terms.map((term) => ({ term, delta }));
  return { kind: 'grow', at: (growth) => together(by(start, -growth), by(end, growth)) };
}

// shapeAxis
// A shape's axis, from its plan for the edge dragged.
function shapeAxis(axis: ShapeAxis): CentreAxis {
  if (axis.kind === 'refused') return axis;
  if (axis.kind === 'still') return { kind: 'grow', at: () => [] };

  // --- Points: scaled about the middle of the box round them ---
  if (axis.kind === 'scale') {
    const { min, max, points } = axis;
    const span = max - min;
    return {
      kind: 'grow',
      at: (growth) => points.map(({ term, at }) => ({ term, delta: Math.round(min - growth + ((at - min) * (span + 2 * growth)) / span) - at })),
    };
  }

  // --- A radius: the dragged edge is `reach` pixels from the centre at the radius now ---
  // Where the shape draws nothing on that side, the other side's reach stands in.
  const [before, after] = axis.reach;
  const reach = axis.edge === 'start' ? before || after : after || before;
  const from = axis.length.from;
  return { kind: 'grow', at: (growth) => [{ term: axis.length, delta: Math.max(1, Math.round(from + (growth * from) / reach)) - from }] };
}

/**
 * @brief Plans one element's resize from its middle, from its attributes in `cst`.
 *
 * @param cst       The text the gesture starts from.
 * @param name      The element's name.
 * @param handle    The handle being dragged; an axis it does not move is planned
 *                  from its end edge, since Shift's ratio moves that too.
 * @param placement Where the pipeline placed it; undefined if not drawn.
 * @return Its plan; undefined if no element has that name.
 */
export function planCentreResize(cst: CstDocument, name: string, handle: Handle, placement: Placement | undefined): CentrePlan | undefined {
  const element = findElement(cst, name);
  const start = planHandleResize(cst, name, { horizontal: 'start', vertical: 'start' }, placement);
  const end = planHandleResize(cst, name, { horizontal: 'end', vertical: 'end' }, placement);
  if (element === undefined || start === undefined || end === undefined) return undefined;
  const axis = (which: Axis): CentreAxis => {
    if (start.kind === 'shape' && end.kind === 'shape') return shapeAxis((handle[which] === 'start' ? start : end).plan[which]);
    if (start.kind !== 'box' || end.kind !== 'box') return { kind: 'grow', at: () => [] };
    if (!isCentred(element, which, placement)) return boxAxis(start.plan[which], end.plan[which]);
    // Centred already, so its size alone: each edge takes half of what it gains.
    const size = planCentredSize(element, which, placement);
    return size.kind === 'refused' ? size : { kind: 'grow', at: (growth) => size.terms.map((term) => ({ term, delta: 2 * growth })) };
  };
  return { name, horizontal: axis('horizontal'), vertical: axis('vertical') };
}

// isCentred
// Whether an element is centred on an axis by its attribute.
function isCentred(element: CstElement, axis: Axis, placement: Placement | undefined): boolean {
  const centring = element.attributes.find((attr) => attr.name === AXIS_ATTRIBUTES[axis].centre)?.value;
  return isCentringOn(centring) && (placement === undefined || isRectangular(placement.manifest));
}

/**
 * @brief Every attribute the plan writes, with the delta it moves by.
 *
 * @param plan    The plan.
 * @param growthX How far each side edge moves out, in device pixels; negative is in.
 * @param growthY The same for the top and the bottom.
 */
export function centreTerms(plan: CentrePlan, growthX: number, growthY: number): TermDelta[] {
  const horizontal = plan.horizontal.kind === 'grow' ? plan.horizontal.at(growthX) : [];
  const vertical = plan.vertical.kind === 'grow' ? plan.vertical.at(growthY) : [];
  // A circle's one radius is both axes': the axis that moves decides, or the larger of two.
  const shared = (one: TermDelta, other: TermDelta | undefined): TermDelta => {
    if (other === undefined || growthY === 0) return one;
    if (growthX === 0) return other;
    return one.delta >= other.delta ? one : other;
  };
  return [
    ...horizontal.map((one) => shared(one, vertical.find((other) => other.term.attribute === one.term.attribute))),
    ...vertical.filter((one) => !horizontal.some((other) => other.term.attribute === one.term.attribute)),
  ];
}

/** @brief Why the resize does not follow the pointer: each distinct refusal on an axis it moves along. */
export function centreRefusals(plan: CentrePlan, growthX: number, growthY: number): string[] {
  const reasons = [
    ...(plan.horizontal.kind === 'refused' && growthX !== 0 ? [plan.horizontal.reason] : []),
    ...(plan.vertical.kind === 'refused' && growthY !== 0 ? [plan.vertical.reason] : []),
  ];
  return [...new Set(reasons)];
}

/**
 * @brief A growth clamped so the element keeps at least one pixel of size.
 *
 * @param growth How far each edge moves out.
 * @param size   The element's size on the axis when the gesture began.
 */
export function clampGrowth(growth: number, size: number): number {
  return Math.max(growth, -Math.floor((size - 1) / 2));
}
