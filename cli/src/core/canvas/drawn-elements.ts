/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/canvas/drawn-elements.ts
 * Purpose: Where each element of a drawn screen is, in display pixels, by the
 *          name written in the XML. The designer hit-tests, selects and
 *          outlines with these rectangles and `u8g2gl render --json` reports
 *          them, so what an agent is told is what the canvas shows.
 * Description: Rectangles come from the generator's own placement
 *              (`placeScreen()`), never a second calculation. A screen draws
 *              more elements than are written in it: a composite instance is
 *              drawn through its children, which belong to the instance.
 *
 * Exports:
 * - Rect:               A device-space rectangle
 * - DrawnTarget:        One drawn element's rectangle and the written element it belongs to
 * - DrawnStep:          One drawn element, in draw order
 * - SelectableElements: What selectable() finds
 * - screenSteps():      A screen's draw order as drawn steps
 * - selectable():       The rectangles, targets and placements of drawn steps
 */

import type { Placement } from '../generator/emit/screen-model.js';
import type { RealisedElement, RealisedScreen } from '../realise/index.js';
import { drawnExtent } from '../resolver/index.js';

/** A device-space rectangle. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** One drawn element: where it is, and the element written in the shown file it belongs to. */
export interface DrawnTarget {
  readonly name: string;
  /** Its rectangle, in device pixels. */
  readonly rect: Rect;
}

/** One drawn element, as {@link selectable} reads it. */
export interface DrawnStep {
  /** Its identifier in the scene. */
  readonly identifier: string;
  /** The element written in the shown file it belongs to; empty for none. */
  readonly name: string;
  /** Whether it is that element itself, rather than drawn inside it. */
  readonly own: boolean;
  readonly placement: Placement | undefined;
}

/**
 * @brief A screen's draw order as drawn steps: each element belongs to the
 *        element written in the screen, itself or the outermost composite
 *        instance it was expanded through (ui_spec §8: a hit on a composite's
 *        child selects the instance).
 *
 * @param realised   The screen's realisation, in draw order.
 * @param placements `placeScreen()`'s placements for it.
 */
export function screenSteps(realised: RealisedScreen, placements: ReadonlyMap<RealisedElement, Placement>): DrawnStep[] {
  return realised.drawOrder.map((step) => {
    const outer = step.element.element.instantiation[0];
    return {
      identifier: step.element.identifier,
      name: outer?.identifier ?? step.element.identifier,
      own: outer === undefined,
      placement: placements.get(step.element),
    };
  });
}

/** What of a drawn frame can be pointed at, and where each element is. */
export interface SelectableElements {
  /** Each written element's rectangle: its own, else the box around what it draws. */
  readonly bounds: Map<string, Rect>;
  /** Each written element's own rectangle, in its container's coordinates. */
  readonly placed: Map<string, Rect>;
  /** Every drawn element's rectangle and the written element it belongs to, in draw order. */
  readonly targets: DrawnTarget[];
  /** Each written element's placement. */
  readonly placements: Map<string, Placement>;
  /** Each drawn element's identifier in the scene, to the written element it belongs to. */
  readonly drawnBy: Map<string, string>;
}

/**
 * @brief The drawn frame's hit targets, selectable rectangles, each element's
 *        own rectangle in its container's coordinates (`placed`), and the
 *        placements of the elements written in the shown file.
 *
 * Each drawn element is a target of the element written in the shown file it
 * belongs to. An instance's rectangle is its own when it has one, else the box
 * around its children's; an instance has no `placed` rectangle, having no
 * geometry attributes of its own to detach.
 *
 * @param steps The drawn elements, in draw order, which is the targets' order.
 */
export function selectable(steps: readonly DrawnStep[]): SelectableElements {
  const targets: DrawnTarget[] = [];
  const drawnBy = new Map<string, string>();
  const own = new Map<string, Rect>();
  const placed = new Map<string, Rect>();
  const placementsOut = new Map<string, Placement>();
  const drawn = new Map<string, Rect>();
  for (const step of steps) {
    const placement = step.placement;
    const rect = placement === undefined ? undefined : rectangleOf(placement);
    const name = step.name;
    if (name !== '') drawnBy.set(step.identifier, name);
    if (rect === undefined || name === '') continue;
    targets.push({ name, rect });
    if (step.own) {
      own.set(name, rect);
      if (placement !== undefined) {
        // Relative to the container, as the attributes are written (§7.2).
        placed.set(name, { ...rect, x: rect.x - placement.origin.x, y: rect.y - placement.origin.y });
        placementsOut.set(name, placement);
      }
    } else {
      const box = drawn.get(name);
      drawn.set(name, box === undefined ? rect : union(box, rect));
    }
  }
  const bounds = new Map(drawn);
  for (const [name, rect] of own) bounds.set(name, rect);
  return { bounds, placed, targets, placements: placementsOut, drawnBy };
}

// union
// The smallest rectangle containing both.
function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

// rectangleOf
// One placed element's device-space rectangle. A rectangle element has x, y,
// width and height once placed; a line or triangle has only endpoints, so its
// rectangle is their box, one pixel wide where the points share an axis.
// Anything else (a circle or an ellipse, placed by a centre and radii; an
// hline or vline, which has one size) is boxed by what it draws, the
// resolver's drawn extent, which reaches a radius from the centre only on the
// sides its `segments` draw, and is one pixel thick on an axis the element only
// starts on. That last path is a fallback only, so no element the first two
// box changes its rectangle. Undefined for an element with no extent on an
// axis, which nothing can hit.
//   placement — the element's placement
function rectangleOf(placement: Placement): Rect | undefined {
  const { geometry, extras } = placement.absolute;
  const x = geometry.x?.value;
  const y = geometry.y?.value;
  const width = geometry.width?.value;
  const height = geometry.height?.value;
  if (x !== undefined && y !== undefined && width !== undefined && height !== undefined) {
    return { x, y, width, height };
  }
  const xs = extras.filter((e) => e.axis === 'horizontal' && e.coordinate !== undefined).map((e) => e.coordinate?.value ?? 0);
  const ys = extras.filter((e) => e.axis === 'vertical' && e.coordinate !== undefined).map((e) => e.coordinate?.value ?? 0);
  if (xs.length === 0 || ys.length === 0) return extentRectangle(placement);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: left, y: top, width: Math.max(...xs) - left + 1, height: Math.max(...ys) - top + 1 };
}

// extentRectangle
// The box of pixels an element draws (`drawnExtent()`), as a rectangle;
// undefined when either axis is not known at build time or draws nothing.
//   placement — the element's placement
function extentRectangle(placement: Placement): Rect | undefined {
  const { horizontal, vertical } = drawnExtent(placement.absolute, placement.manifest);
  if (horizontal === undefined || vertical === undefined) return undefined;
  return {
    x: horizontal.min.value,
    y: vertical.min.value,
    width: horizontal.max.value - horizontal.min.value + 1,
    height: vertical.max.value - vertical.min.value + 1,
  };
}
