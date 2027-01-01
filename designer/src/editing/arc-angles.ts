/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/arc-angles.ts
 * Purpose: An arc's two ends as handles on the canvas (ui_spec §8). A box's
 *          eight handles change an arc's centre and radius, but nothing about
 *          a box says where an arc starts or stops, so without these an arc's
 *          sweep could be set only in the property panel or the XML. Each end
 *          is a round handle on the arc; dragging it moves that end around the
 *          circle and writes the angle in whole degrees, as one undo stop.
 * Description: Offered to any element whose manifest declares `start_angle`
 *              and `end_angle`, never by tag ([D-17]): one placed by a centre
 *              and a radius, or one with a box, whose circle is the largest
 *              that fits it, as a gauge's dial is. Angles follow the arc's own convention
 *              (§6.2): degrees, 0 at 3 o'clock, increasing clockwise.
 *
 *              Where a handle sits: on the circle through the middle of the
 *              arc's thickness, at the end's angle, rounded to a pixel; on a
 *              box's circle itself, where its dial's ticks start. An
 *              angle not written sits at its manifest default.
 *
 *              What a drag writes: the angle of the pointer about the centre
 *              pixel's middle, rounded to a whole degree. The start is written
 *              in 0–359 and the end in 1–360, so dragging the end of an arc
 *              that starts at 0 to 3 o'clock gives the whole ring (0 → 360)
 *              rather than an empty sweep (0 → 0). Both are inside the
 *              validator's 0–360.
 *
 *              Refusals follow the move rule: a bound angle (`bind_end_angle`)
 *              refuses its handle, naming the subject; an angle written as an
 *              expression refuses, naming it. An unwritten angle is inserted,
 *              and removed again if the drag ends where it began.
 *
 * Exports:
 * - ArcEnd:              Which end of an arc: `start` or `end`
 * - ArcAnglePlan:        One end's drag: the term it rewrites, or why it refuses
 * - arcEndPoints():      Where an arc's two end handles sit, start first
 * - planArcAngle():      Plan the drag of one end
 * - arcAngleAt():        The whole-degree angle a pointer position gives an end
 * - arcAngleEdits():     An end's drag at a pointer position, as edits to the text
 * - arcAngleRefusals():  Why either end's handle would not follow a drag
 */

import type { CstDocument, TextEdit } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { ARC_SWEEP_ATTRIBUTES } from '@u8g2gl/core/resolver/index.js';
import { findElement, INTEGER_LITERAL, termEdits, type AxisTerm } from './placement-rules';
import type { Point } from './shape-resize-rules';

/** Which end of an arc: where its sweep starts, or where it ends. */
export type ArcEnd = 'start' | 'end';

/**
 * One end's drag: the angle term it rewrites and the centre it measures from,
 * or the reason it refuses.
 */
export type ArcAnglePlan =
  | { readonly kind: 'angle'; readonly name: string; readonly end: ArcEnd; readonly term: AxisTerm; readonly centre: Point }
  | { readonly kind: 'refused'; readonly name: string; readonly end: ArcEnd; readonly reason: string };

/** The attribute each end writes. */
const END_ATTRIBUTE: Readonly<Record<ArcEnd, string>> = { start: ARC_SWEEP_ATTRIBUTES.start, end: ARC_SWEEP_ATTRIBUTES.end };

/** The geometry an arc's handles are drawn from, in device pixels. */
interface ArcGeometry {
  readonly cx: number;
  readonly cy: number;
  /** The radius of the circle through the middle of the thickness. */
  readonly mid: number;
  readonly angles: Readonly<Record<ArcEnd, number>>;
}

// declares
// Whether the element's manifest declares a prop.
function declares(placement: Placement, name: string): boolean {
  return placement.manifest.api.props.some((prop) => prop.name === name);
}

// propValue
// An int prop's value as drawn: the resolved literal when written, else the
// manifest's default; undefined when written but not a literal.
function propValue(placement: Placement, name: string): number | undefined {
  const property = placement.absolute.properties.find((candidate) => candidate.attribute === name);
  if (property !== undefined) return property.value?.value;
  const fallback = Number(placement.manifest.api.props.find((prop) => prop.name === name)?.default);
  return Number.isInteger(fallback) ? fallback : undefined;
}

// arcGeometry
// The centre, mid-thickness radius and angles an arc is drawn with, if the
// element is an arc and all of them are known.
function arcGeometry(placement: Placement | undefined): ArcGeometry | undefined {
  // --- Step 1: An arc is what declares both angles, and they are known ---
  if (placement === undefined || !declares(placement, END_ATTRIBUTE.start) || !declares(placement, END_ATTRIBUTE.end)) return undefined;
  const { x, y, width: w, height: h } = placement.absolute.geometry;
  const start = propValue(placement, END_ATTRIBUTE.start);
  const end = propValue(placement, END_ATTRIBUTE.end);
  if (x?.value === undefined || y?.value === undefined || start === undefined || end === undefined) return undefined;

  // --- Step 2: In a box, the largest circle inside its padding, as u8g2gl_gauge::render() fits it ---
  // A padding set by a style is not seen here; it moves a handle by a pixel or two.
  if (declares(placement, 'width') && declares(placement, 'height')) {
    if (w?.value === undefined || h?.value === undefined) return undefined;
    const fitted = Math.trunc((Math.min(w.value, h.value) - 2 * (propValue(placement, 'padding') ?? 0) - 1) / 2);
    if (fitted < 1) return undefined;
    return { cx: x.value + Math.trunc((w.value - 1) / 2), cy: y.value + Math.trunc((h.value - 1) / 2), mid: fitted, angles: { start, end } };
  }

  // --- Step 3: Placed by a centre and a radius: the middle of its thickness ---
  const cx = x.value;
  const cy = y.value;
  const radius = placement.absolute.extras.find((extra) => extra.kind === 'length' && (extra.spans?.length ?? 0) === 2)?.coordinate?.value;
  if (radius === undefined || radius <= 0) return undefined;
  const width = Math.min(radius, Math.max(1, propValue(placement, ARC_SWEEP_ATTRIBUTES.width) ?? 1));
  return { cx, cy, mid: radius - (width - 1) / 2, angles: { start, end } };
}

/**
 * @brief Where an arc's two end handles sit, in device pixels: start, then end.
 *
 * @param placement Where the element was drawn; undefined if not drawn.
 * @return The two points; empty for an element that is not an arc, or one whose
 *         centre, radius or angles the canvas does not know.
 */
export function arcEndPoints(placement: Placement | undefined): Point[] {
  const arc = arcGeometry(placement);
  if (arc === undefined) return [];
  return (['start', 'end'] as const).map((end) => {
    const radians = (arc.angles[end] * Math.PI) / 180;
    return { x: Math.round(arc.cx + arc.mid * Math.cos(radians)), y: Math.round(arc.cy + arc.mid * Math.sin(radians)) };
  });
}

/**
 * @brief Plans the drag of one end of an arc, from the text it starts from.
 *
 * @param cst       The text the gesture starts from.
 * @param name      The element's name.
 * @param end       Which end.
 * @param placement Where it was drawn.
 * @return The plan, or a refusal with its reason; undefined if the element is
 *         gone or is not an arc.
 */
export function planArcAngle(cst: CstDocument, name: string, end: ArcEnd, placement: Placement | undefined): ArcAnglePlan | undefined {
  const element = findElement(cst, name);
  const arc = arcGeometry(placement);
  if (element === undefined || placement === undefined || arc === undefined) return undefined;
  const attribute = END_ATTRIBUTE[end];
  const refuse = (reason: string): ArcAnglePlan => ({ kind: 'refused', name, end, reason });

  // --- Step 1: A binding drives the angle at run time; the handle may not ---
  const binding = placement.manifest.api.bindings.find((candidate) => candidate.setter === attribute);
  const bound = binding === undefined ? undefined : element.attributes.find((attr) => attr.name === binding.name)?.value;
  if (binding !== undefined && bound !== undefined) return refuse(`${attribute} is bound to \`${bound}\``);

  // --- Step 2: Written, it must be a literal; unwritten, it is inserted at its default ---
  const written = element.attributes.find((attr) => attr.name === attribute)?.value;
  if (written !== undefined && !INTEGER_LITERAL.test(written)) return refuse(`${attribute} is computed from \`${written}\``);
  const from = written === undefined ? arc.angles[end] : Number(written);
  return { kind: 'angle', name, end, term: { attribute, from, sign: 1, inserted: written === undefined }, centre: { x: arc.cx, y: arc.cy } };
}

/**
 * @brief The whole-degree angle a pointer position gives one end of an arc.
 *
 * @param centre  The arc's centre pixel.
 * @param pointer The pointer, in device pixels, unrounded.
 * @param end     Which end: the start is written in 0–359, the end in 1–360.
 * @return The angle; undefined at the centre itself, which has none.
 */
export function arcAngleAt(centre: Point, pointer: Point, end: ArcEnd): number | undefined {
  // The pointer is measured from the middle of the centre pixel.
  const dx = pointer.x - (centre.x + 0.5);
  const dy = pointer.y - (centre.y + 0.5);
  if (dx === 0 && dy === 0) return undefined;
  const degrees = (((Math.round((Math.atan2(dy, dx) * 180) / Math.PI) % 360) + 360) % 360);
  return end === 'end' && degrees === 0 ? 360 : degrees;
}

/**
 * @brief The edits that put one end's drag at a pointer position into the text.
 *
 * @param cst     The current text's CST.
 * @param plan    The plan made when the gesture began.
 * @param pointer The pointer, in device pixels.
 * @return Edits against `cst.text`; none for a refusal, the centre itself, or
 *         an element that is gone.
 */
export function arcAngleEdits(cst: CstDocument, plan: ArcAnglePlan, pointer: Point): TextEdit[] {
  if (plan.kind !== 'angle') return [];
  const element = findElement(cst, plan.name);
  const angle = arcAngleAt(plan.centre, pointer, plan.end);
  if (element === undefined || angle === undefined) return [];
  return termEdits(cst, element, [{ term: plan.term, delta: angle - plan.term.from }]);
}

/**
 * @brief Why an arc's end handles would not follow a drag: what the property
 *        panel says about a selected arc before any drag shows it.
 *
 * @param cst       The current text.
 * @param name      The element's name.
 * @param placement Where it was drawn; undefined if not drawn.
 * @return The distinct reasons, start first; empty when both handles work or
 *         the element is not an arc.
 */
export function arcAngleRefusals(cst: CstDocument, name: string, placement: Placement | undefined): string[] {
  const reasons: string[] = [];
  for (const end of ['start', 'end'] as const) {
    const plan = planArcAngle(cst, name, end, placement);
    if (plan?.kind === 'refused' && !reasons.includes(plan.reason)) reasons.push(plan.reason);
  }
  return reasons;
}
