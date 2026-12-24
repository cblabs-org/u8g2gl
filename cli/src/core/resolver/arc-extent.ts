/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/resolver/arc-extent.ts
 * Purpose: What an arc actually draws, exactly, for §7.2's bounds.
 *          A quarter arc at a display corner must validate, and the same arc
 *          one pixel further out must not, so its extent cannot be the whole
 *          circle's, nor a floating-point estimate that is off by a pixel
 *          where U8G2's own arctan approximation is. It is computed by an
 *          integer port of U8G2's `u8g2_draw_arc` (`u8g2_arc.c`, 2.36.18), fed
 *          the angles `u8g2gl_draw_arc()` converts to, so it plots the same
 *          pixels. test/test_arc_boxes.cpp writes the real-U8G2 boxes for a
 *          grid of sweeps, and a CLI test holds this port to that table, so a
 *          U8G2 bump that moves a pixel fails the build.
 * Description: The sweep is a **drawing contract named by attribute**, like
 *              `segments` ([D-17]): an element whose manifest declares
 *              `start_angle` and `end_angle` draws an arc about its centre and
 *              radius, `arc_width` pixels thick. Nothing here names an element.
 *              The angle conversion and the empty and full rules mirror
 *              `u8g2gl_draw_arc()` (src/draw/u8g2gl_draw.cpp) line for line:
 *              - `end - start >= 360` is the full ring, U8G2's `(0, 0)`;
 *              - otherwise both angles are taken mod 360 and converted to
 *                U8G2's anticlockwise 0–255, `u(d) = (256 - round(d * 256 /
 *                360)) mod 256`, swapped because the direction is reversed;
 *              - equal U8G2 angles (an empty sweep, or one under U8G2's 1.4°
 *                step) draw nothing.
 *              Isomorphic; integer arithmetic only.
 *
 * Exports:
 * - ARC_SWEEP_ATTRIBUTES: The attributes that make up the arc drawing contract
 * - ARC_ANGLE_MIN, ARC_ANGLE_MAX: The range a literal angle is held to
 * - U8g2ArcAngles:        The two angles U8G2's drawArc is called with
 * - ArcBox:               The pixels an arc draws, as offsets from its centre
 * - u8g2ArcAngles():      Clockwise degrees to drawArc's angles, or nothing drawn
 * - arcPixelBox():        The box of pixels a thick arc sets, by the port
 */

/**
 * The attributes of the arc drawing contract (§6.2): the sweep's two ends in
 * clockwise degrees, and the thickness drawn inwards from `radius`. Named by
 * attribute, never by tag ([D-17]).
 */
export const ARC_SWEEP_ATTRIBUTES = {
  start: 'start_angle',
  end: 'end_angle',
  width: 'arc_width',
} as const;

/** The smallest literal angle the validator accepts, in degrees (§6.2; check 3d in validate-geometry.ts). */
export const ARC_ANGLE_MIN = 0;

/** The largest literal angle the validator accepts, in degrees (§6.2; check 3d in validate-geometry.ts). */
export const ARC_ANGLE_MAX = 360;

/** The two angles `drawArc` is called with: 0–255 per turn, anticlockwise. */
export interface U8g2ArcAngles {
  readonly start: number;
  readonly end: number;
}

/** The pixels an arc sets, as inclusive offsets from its centre. */
export interface ArcBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

// normaliseDegrees
// Any angle into [0, 360), as arc_normalise_degrees() does.
function normaliseDegrees(degrees: number): number {
  return (((degrees % 360) + 360) % 360);
}

// degreesToU8g2
// A normalised clockwise angle to U8G2's anticlockwise step, rounding half up,
// as arc_degrees_to_u8g2() does: (256 - round(d * 256 / 360)) mod 256.
function degreesToU8g2(degrees: number): number {
  const steps = Math.floor((degrees * 256 + 180) / 360);
  return (256 - steps) & 0xff;
}

/**
 * @brief The angles `u8g2gl_draw_arc()` passes to U8G2's `drawArc` for a sweep.
 *
 * @param startAngle Clockwise degrees, any integer.
 * @param endAngle   Clockwise degrees, any integer.
 * @return `drawArc`'s two angles, `(0, 0)` for a full ring; undefined when the
 *         sweep draws nothing (empty, or smaller than U8G2's 1.4° step).
 */
export function u8g2ArcAngles(startAngle: number, endAngle: number): U8g2ArcAngles | undefined {
  // --- Step 1: A whole turn or more is U8G2's full ring ---
  if (endAngle - startAngle >= 360) {
    return { start: 0, end: 0 };
  }
  // --- Step 2: Reverse the direction, so the two ends swap ---
  const start = degreesToU8g2(normaliseDegrees(endAngle));
  const end = degreesToU8g2(normaliseDegrees(startAngle));
  // --- Step 3: Equal angles would be U8G2's full ring; they draw nothing ---
  return start === end ? undefined : { start, end };
}

// u8g2ArcRing
// An integer port of u8g2_draw_arc() (u8g2_arc.c, 2.36.18): visits every pixel
// one call of radius `rad` sets, as offsets from the centre, in U8G2's order.
// The arctan approximation is computed in exact integers: (ratio - 255) is
// unsigned in C, but the product it enters stays positive and below 2^32, so
// the modular arithmetic there gives the true value, which is what this uses.
//   rad    — the ring's radius, >= 1
//   angles — drawArc's start and end
//   visit  — receives each pixel's (dx, dy)
function u8g2ArcRing(rad: number, angles: U8g2ArcAngles, visit: (dx: number, dy: number) => void): void {
  // --- Step 1: Manage angle inputs, as U8G2 does ---
  const full = angles.start === angles.end;
  const inverted = angles.start > angles.end;
  const aStart = inverted ? angles.end : angles.start;
  const aEnd = inverted ? angles.start : angles.end;
  const on = (inside: boolean): boolean => full || inside !== inverted;

  // --- Step 2: Trace one octant with the Andres algorithm, plotting all eight ---
  let x = 0;
  let y = rad;
  let d = rad - 1;
  while (y >= x) {
    let ratio = Math.floor((x * 255) / y);
    ratio = Math.floor((ratio * (770195 - (ratio - 255) * (ratio + 941))) / 6137491);

    if (on(ratio >= aStart && ratio < aEnd)) visit(y, -x);
    if (on(ratio + aEnd > 63 && ratio + aStart <= 63)) visit(x, -y);
    if (on(ratio + 64 >= aStart && ratio + 64 < aEnd)) visit(-x, -y);
    if (on(ratio + aEnd > 127 && ratio + aStart <= 127)) visit(-y, -x);
    if (on(ratio + 128 >= aStart && ratio + 128 < aEnd)) visit(-y, x);
    if (on(ratio + aEnd > 191 && ratio + aStart <= 191)) visit(-x, y);
    if (on(ratio + 192 >= aStart && ratio + 192 < aEnd)) visit(x, y);
    if (on(ratio + aEnd > 255 && ratio + aStart <= 255)) visit(y, x);

    // --- Step 3: Step to the next pixel of the octant ---
    if (d >= 2 * x) {
      d = d - 2 * x - 1;
      x = x + 1;
    } else if (d < 2 * (rad - y)) {
      d = d + 2 * y - 1;
      y = y - 1;
    } else {
      d = d + 2 * (y - x - 1);
      y = y - 1;
      x = x + 1;
    }
  }
}

/**
 * @brief The box of pixels `u8g2gl_draw_arc()` sets, relative to its centre.
 *
 * Exact: the union of every ring `radius, radius - 1, …` the runtime draws,
 * each plotted by the port of `u8g2_draw_arc`.
 *
 * @param radius     Outer radius; `<= 0` draws nothing.
 * @param startAngle Clockwise degrees, any integer.
 * @param endAngle   Clockwise degrees, any integer.
 * @param arcWidth   Thickness; `<= 0` draws nothing, more than `radius` is
 *                   clamped to it, as the runtime does.
 * @return The inclusive box, or undefined when nothing is drawn.
 */
export function arcPixelBox(radius: number, startAngle: number, endAngle: number, arcWidth: number): ArcBox | undefined {
  // --- Step 1: The runtime's refusals, in its order ---
  if (radius <= 0 || arcWidth <= 0) {
    return undefined;
  }
  const angles = u8g2ArcAngles(startAngle, endAngle);
  if (angles === undefined) {
    return undefined;
  }

  // --- Step 2: Union the rings, outermost first ---
  const passes = Math.min(arcWidth, radius);
  let box: { minX: number; maxX: number; minY: number; maxY: number } | undefined;
  for (let pass = 0; pass < passes; ++pass) {
    u8g2ArcRing(radius - pass, angles, (dx, dy) => {
      if (box === undefined) {
        box = { minX: dx, maxX: dx, minY: dy, maxY: dy };
        return;
      }
      box.minX = Math.min(box.minX, dx);
      box.maxX = Math.max(box.maxX, dx);
      box.minY = Math.min(box.minY, dy);
      box.maxY = Math.max(box.maxY, dy);
    });
  }
  return box;
}
