/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/resolver/drawn-extent.ts
 * Purpose: What an element actually draws, as a box of device pixels relative to
 *          its container — the Chief Architect's ruling 6 of 2026-09-19 (§7.2):
 *          an element that is not a rectangle is bounds-checked by what it
 *          draws. A pixel is a 1×1 box; a line the box around its endpoints; a
 *          triangle the box around its vertices; a circle or ellipse the box
 *          around the segments its `segments` bits select; an arc the box of
 *          the pixels its sweep plots. Checking a partial arc against its
 *          whole circle would reject a quarter-circle at a display corner,
 *          where every pixel drawn is on the display.
 * Description: One function, `drawnExtent()`, and one data table,
 *              `SEGMENT_EXTENTS`, so the derivation exists once for the validator
 *              and anything else that needs it (the designer's selection box,
 *              later). Everything is read from the resolved model, never from a
 *              list of elements ([D-17]); per axis:
 *              - a start with a size (`x` with `width`) spans `start .. start+size-1`;
 *              - a start with a length spanning the axis (`x` with `radius`) is a
 *                centre, extending by the length on the sides the segments select;
 *                or, for an element declaring the arc sweep (`start_angle` and
 *                `end_angle`, named by attribute like `segments`), exactly as far
 *                as the pixels `arcPixelBox()` finds (arc-extent.ts). A sweep not
 *                known at build time — a bound or unresolved angle or
 *                thickness — is measured as the whole circle;
 *              - a start with neither is one pixel (a pixel, or an hline's `y`);
 *              - every point on the axis (`x1`, `x2`, …) is included;
 *              - a list of corners (`type="points"`) reaches from the start to
 *                its furthest corner each way.
 *              An axis with anything written but not resolved to a literal has no
 *              extent: it is not known at build time, and whatever made it so is
 *              already a diagnostic (or a binding, known only at run time).
 *
 *              How U8G2 draws a quadrant is what the table encodes: its
 *              `u8g2_draw_circle_section` draws upper-right as `(x0 + x, y0 - y)`
 *              for `x, y` in `0..r` (`u8g2_circle.c`), so a quadrant includes the
 *              centre's own row and column and reaches `r` pixels on one side of
 *              each. Ellipses are drawn the same way with `rx` and `ry`.
 *
 * Exports:
 * - ExtentEdge:       One edge of an extent, and the attributes it came from
 * - AxisExtent:       The first and last pixel drawn along one axis (inclusive)
 * - DrawnExtent:      Both axes; either absent when not known at build time
 * - SEGMENT_EXTENTS:  Which sides of its centre each `segments` value draws on
 * - drawnExtent():    The box of pixels an element draws, an arc's by its sweep
 */

import type { EffectiveManifest } from '../manifest/manifest-registry.js';
import { cornersOf } from '../schema/points.js';
import { ARC_SWEEP_ATTRIBUTES, arcPixelBox, type ArcBox } from './arc-extent.js';
import type { ResolvedCoordinate, ResolvedElement } from './resolve.js';

/** One edge of an extent: a pixel coordinate, and what it was derived from. */
export interface ExtentEdge {
  /** The coordinate, relative to the container, inclusive. */
  readonly value: number;
  /**
   * The resolved coordinates it came from, with their provenance: `[x, radius]`
   * for a circle's reach, `[x2]` for a line's endpoint, `[x, width]` for a span.
   */
  readonly from: readonly ResolvedCoordinate[];
  /** For an edge a listed corner makes: the list's attribute, and the corner's distance from the start. */
  readonly corner?: { readonly attribute: string; readonly distance: number };
}

/** The first and last pixel an element draws along one axis, inclusive. */
export interface AxisExtent {
  readonly min: ExtentEdge;
  readonly max: ExtentEdge;
}

/**
 * The box of pixels an element draws. An axis is absent when it is not known at
 * build time, or when the element draws nothing along it (a zero size).
 */
export interface DrawnExtent {
  readonly horizontal?: AxisExtent;
  readonly vertical?: AxisExtent;
}

/** How far a segment reaches from its centre, in units of the radius: `[before, after]`. */
type Reach = readonly [before: 0 | 1, after: 0 | 1];

/**
 * Which sides of its centre each `segments` value draws on (§6.2, `u8g2_circle.c`).
 * `before` is left or up, `after` right or down, in device coordinates where `y`
 * grows downward — so the upper quadrants reach up (`before`) and not down.
 *
 * These name the drawing contract of the `segments` attribute, not elements: the
 * values are the ones `u8g2gl_circle.xml` and `u8g2gl_ellipse.xml` declare, and
 * the runtime mirrors U8G2's option bits for them (`u8g2gl_draw_segment_t`).
 */
export const SEGMENT_EXTENTS: Readonly<Record<string, { readonly horizontal: Reach; readonly vertical: Reach }>> = {
  all: { horizontal: [1, 1], vertical: [1, 1] },
  upper_right: { horizontal: [0, 1], vertical: [1, 0] },
  upper_left: { horizontal: [1, 0], vertical: [1, 0] },
  lower_right: { horizontal: [0, 1], vertical: [0, 1] },
  lower_left: { horizontal: [1, 0], vertical: [0, 1] },
};

/** The attribute that selects the segments of an arc (§6.2). */
const SEGMENTS_ATTRIBUTE = 'segments';

/** One axis's attribute names, which member of the rectangle they are, and its arc box edges. */
const AXES = [
  { name: 'horizontal', start: 'x', size: 'width', arcMin: 'minX', arcMax: 'maxX' },
  { name: 'vertical', start: 'y', size: 'height', arcMin: 'minY', arcMax: 'maxY' },
] as const;

/**
 * An element's arc sweep: not an arc (`none`), an arc whose sweep is not known at
 * build time and is measured as its whole circle (`circle`), or the literal
 * sweep, as clockwise degrees and a thickness (`sweep`).
 */
type ArcSweep =
  | { readonly kind: 'none' }
  | { readonly kind: 'circle' }
  | { readonly kind: 'sweep'; readonly start: number; readonly end: number; readonly width: number };

// edge
// An extent edge at `value`, derived from the coordinates given.
function edge(value: number, from: readonly ResolvedCoordinate[]): ExtentEdge {
  return { value, from };
}

// widen
// The union of an extent so far and one more pixel range; the first edge wins a tie.
function widen(extent: AxisExtent | undefined, min: ExtentEdge, max: ExtentEdge): AxisExtent {
  if (extent === undefined) {
    return { min, max };
  }
  return {
    min: min.value < extent.min.value ? min : extent.min,
    max: max.value > extent.max.value ? max : extent.max,
  };
}

// segmentsOf
// The element's selected segments: as written, else the manifest's default, else
// every segment. Undefined when the value is not one the table knows — an invalid
// enum, which Pass 4 reports, or a `$prop` not yet substituted.
function segmentsOf(element: ResolvedElement, manifest: EffectiveManifest | undefined): string | undefined {
  const written = element.node.attributes[SEGMENTS_ATTRIBUTE];
  const declared = manifest?.api.props.find((prop) => prop.name === SEGMENTS_ATTRIBUTE)?.default;
  const value = typeof written === 'string' ? written : (declared ?? 'all');
  return SEGMENT_EXTENTS[value] !== undefined ? value : undefined;
}

// arcSweepOf
// The element's arc sweep, read by attribute ([D-17]): an element is an arc when
// its manifest declares both `start_angle` and `end_angle`. Each of the three
// values is the resolved literal, else the manifest's default. A binding on any
// of them, or a value that did not resolve, leaves the sweep unknown: the
// runtime draws something inside the whole circle, so that is what is measured.
function arcSweepOf(element: ResolvedElement, manifest: EffectiveManifest | undefined): ArcSweep {
  const props = manifest?.api.props ?? [];
  const declares = (name: string): boolean => props.some((prop) => prop.name === name);
  if (!declares(ARC_SWEEP_ATTRIBUTES.start) || !declares(ARC_SWEEP_ATTRIBUTES.end)) {
    return { kind: 'none' };
  }
  const values: number[] = [];
  for (const name of [ARC_SWEEP_ATTRIBUTES.start, ARC_SWEEP_ATTRIBUTES.end, ARC_SWEEP_ATTRIBUTES.width]) {
    const bound = (manifest?.api.bindings ?? []).some(
      (binding) => binding.setter === name && element.node.attributes[binding.name] !== undefined,
    );
    if (bound) {
      return { kind: 'circle' };
    }
    // Written: its literal, absent if it did not resolve. Not written: the default.
    const property = element.properties.find((candidate) => candidate.attribute === name);
    const value =
      property !== undefined ? property.value?.value : Number(props.find((prop) => prop.name === name)?.default);
    if (value === undefined || !Number.isInteger(value)) {
      return { kind: 'circle' };
    }
    values.push(value);
  }
  const [start = 0, end = 0, width = 0] = values;
  return { kind: 'sweep', start, end, width };
}

/**
 * @brief The box of pixels an element draws, relative to its container (§7.2,
 *        ruling 6).
 *
 * @param element  The resolved element.
 * @param manifest Its effective manifest, for the `segments` default.
 * @return Each axis's first and last drawn pixel, with the attributes each edge
 *         came from; an axis is absent when it is not known at build time or
 *         nothing is drawn along it.
 */
export function drawnExtent(element: ResolvedElement, manifest: EffectiveManifest | undefined): DrawnExtent {
  const result: { horizontal?: AxisExtent; vertical?: AxisExtent } = {};
  const arc = arcSweepOf(element, manifest);
  const lists = (manifest?.api.props ?? []).filter((prop) => prop.type === 'points');
  // One box per radius, shared by both axes: the port walks every ring once.
  const arcBoxes = new Map<number, ArcBox | undefined>();
  const arcBoxFor = (radius: number, sweep: Extract<ArcSweep, { kind: 'sweep' }>): ArcBox | undefined => {
    if (!arcBoxes.has(radius)) {
      arcBoxes.set(radius, arcPixelBox(radius, sweep.start, sweep.end, sweep.width));
    }
    return arcBoxes.get(radius);
  };

  for (const axis of AXES) {
    // --- Step 1: Anything written on this axis that did not resolve leaves it unknown ---
    const extras = element.extras.filter(
      (extra) => extra.axis === axis.name || (extra.spans?.includes(axis.name) ?? false),
    );
    if (extras.some((extra) => extra.coordinate === undefined) || element.axes[axis.name].deferred.length > 0) {
      continue;
    }

    let extent: AxisExtent | undefined;
    const start = element.geometry[axis.start];
    const size = element.geometry[axis.size];

    // --- Step 2: The start, as a span, a centre, or one pixel ---
    if (start !== undefined) {
      const lengths = extras.filter((extra) => extra.kind === 'length');
      if (size !== undefined) {
        if (size.value <= 0) {
          continue; // Nothing is drawn along a zero or negative size.
        }
        extent = widen(extent, edge(start.value, [start]), edge(start.value + size.value - 1, [start, size]));
      } else if (lengths.length > 0 && arc.kind === 'sweep') {
        // An arc with a literal sweep reaches exactly as far as its pixels.
        for (const length of lengths) {
          const radius = length.coordinate;
          if (radius === undefined || radius.value < 0) {
            continue;
          }
          const box = arcBoxFor(radius.value, arc);
          if (box === undefined) {
            continue; // An empty or sub-step sweep draws nothing.
          }
          const low = box[axis.arcMin];
          const high = box[axis.arcMax];
          extent = widen(
            extent,
            edge(start.value + low, low !== 0 ? [start, radius] : [start]),
            edge(start.value + high, high !== 0 ? [start, radius] : [start]),
          );
        }
      } else if (lengths.length > 0) {
        const segments = segmentsOf(element, manifest);
        if (segments === undefined) {
          continue;
        }
        const [before, after] = SEGMENT_EXTENTS[segments]?.[axis.name] ?? [1, 1];
        for (const length of lengths) {
          const radius = length.coordinate;
          if (radius === undefined || radius.value < 0) {
            // Step 1 left no unresolved length here; a negative one is reported
            // as such, and reaches nowhere.
            continue;
          }
          extent = widen(
            extent,
            edge(start.value - before * radius.value, before ? [start, radius] : [start]),
            edge(start.value + after * radius.value, after ? [start, radius] : [start]),
          );
        }
      } else if (lists.length > 0) {
        // Corners are measured from the start, which is not itself drawn.
        for (const list of lists) {
          const written = element.node.attributes[list.name] ?? list.default;
          const corners = typeof written === 'string' ? cornersOf(written) : undefined; // one that cannot be drawn has its own error
          for (const corner of corners ?? []) {
            const distance = corner[axis.start];
            const at: ExtentEdge = { ...edge(start.value + distance, [start]), corner: { attribute: list.name, distance } };
            extent = widen(extent, at, at);
          }
        }
      } else {
        extent = widen(extent, edge(start.value, [start]), edge(start.value, [start]));
      }
    }

    // --- Step 3: Every point on this axis ---
    for (const extra of extras) {
      if (extra.kind === 'point' && extra.coordinate !== undefined) {
        const point = edge(extra.coordinate.value, [extra.coordinate]);
        extent = widen(extent, point, point);
      }
    }

    if (extent !== undefined) {
      result[axis.name] = extent;
    }
  }
  return result;
}
