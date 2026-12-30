/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/canvas-zoom.ts
 * Purpose: The canvas's zoom arithmetic (ui_spec §8), said once for the
 *          dropdown, the keys, the View menu, the wheel and a pinch.
 * Description: Whole factors only: a fractional one draws some of the
 *              display's pixels wider than others, which misrepresents a 1-bit
 *              display. So does a whole one on a screen of density 1.5, say, so
 *              a factor is drawn at the nearest whole number of screen pixels. "Fit" may land between the listed steps (5× or 7×), so
 *              a step is to the next one listed above or below the factor drawn.
 *              Pure, so it is tested without a browser.
 *
 * Exports:
 * - FIT:            The zoom choice that follows the panel's size
 * - ZOOMS:          Every choice the dropdown lists
 * - MAX_ZOOM:       The largest factor
 * - ZoomDirection:  In or out
 * - drawnScale():   The size a factor is really drawn at
 * - fitZoom():      The largest factor at which a display fits
 * - zoomStep():     The next step in or out
 * - WheelSteps:     Scrolling, added up into steps
 *
 *     - add():          The step a wheel event completes, if any
 *
 * - PinchSteps:     A pinch's growing scale, as steps
 *
 *     - to():           The step a new scale completes, if any
 */

/** The zoom choice that follows the panel's size. */
export const FIT = 0;

/** Every choice, as the dropdown lists them. */
export const ZOOMS = [FIT, 1, 2, 3, 4, 6, 8] as const;

/** The largest factor. */
export const MAX_ZOOM = 8;

/** 1 zooms in, -1 out. */
export type ZoomDirection = 1 | -1;

/** A size, in whichever pixels its use says. */
interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * @brief The CSS pixels a display pixel is drawn in at a factor: the factor
 *        itself, or, where that is no whole number of screen pixels, the
 *        nearest size that is, and never less than one.
 *
 * @param zoom  The factor.
 * @param ratio Screen pixels per CSS pixel.
 */
export function drawnScale(zoom: number, ratio: number): number {
  return Math.max(1, Math.round(zoom * ratio)) / ratio;
}

/**
 * @brief The largest whole factor at which a display fits, from 1 to
 *        {@link MAX_ZOOM}: 1 even where the display does not fit at all.
 *
 * @param display The display, in device pixels.
 * @param room    The space for it, in CSS pixels.
 * @param ratio   Screen pixels per CSS pixel.
 */
export function fitZoom(display: Size, room: Size, ratio = 1): number {
  const most = Math.min(room.width / display.width, room.height / display.height);
  let fit = MAX_ZOOM;
  while (fit > 1 && drawnScale(fit, ratio) > most) fit -= 1;
  return fit;
}

/**
 * @brief The next listed factor in or out of the one drawn, or undefined at
 *        the end of the list.
 */
export function zoomStep(drawn: number, direction: ZoomDirection): number | undefined {
  const factors = ZOOMS.filter((zoom) => zoom !== FIT);
  return direction > 0 ? factors.find((zoom) => zoom > drawn) : factors.reverse().find((zoom) => zoom < drawn);
}

/**
 * How far a scroll goes for one step, in CSS pixels. A wheel's notch is about
 * 100, so it is always one step; a trackpad's pinch arrives as Ctrl and many
 * small scrolls, and this is about what spreading the fingers by half sends.
 */
const STEP_TRAVEL = 40;

/** A step's rest, in milliseconds, so one flick of a trackpad does not run the whole range. */
const STEP_REST = 40;

/** What one unit of a wheel event's travel is in CSS pixels, by its `deltaMode`. */
const TRAVEL_UNIT = [1, 16, 400] as const;

/** Scrolling, added up into zoom steps. */
export class WheelSteps {
  private travel = 0;
  private steppedAt = Number.NEGATIVE_INFINITY;

  /**
   * @brief Adds a wheel event.
   *
   * One event makes one step at most. A turn the other way starts afresh.
   *
   * @param delta The event's `deltaY`; up, which is negative, zooms in.
   * @param mode  Its `deltaMode`: pixels, lines or pages.
   * @param at    Its time stamp, in milliseconds.
   * @return The step it completes, or undefined.
   */
  add(delta: number, mode: number, at: number): ZoomDirection | undefined {
    if (at - this.steppedAt < STEP_REST) return undefined;
    if (this.travel * delta < 0) this.travel = 0;
    this.travel += delta * (TRAVEL_UNIT[mode] ?? 1);
    if (Math.abs(this.travel) < STEP_TRAVEL) return undefined;
    const step = this.travel < 0 ? 1 : -1;
    this.travel = 0;
    this.steppedAt = at;
    return step;
  }
}

/** The change of scale that makes one step: about the ratio between two listed factors. */
const PINCH_RATIO = 1.4;

/** A pinch as Safari reports it: the whole gesture's scale, from 1. */
export class PinchSteps {
  /** The scale at the last step. */
  private from = 1;

  /** @brief The step a new scale completes since the last one, or undefined. */
  to(scale: number): ZoomDirection | undefined {
    const step = scale >= this.from * PINCH_RATIO ? 1 : scale <= this.from / PINCH_RATIO ? -1 : undefined;
    if (step !== undefined) this.from = scale;
    return step;
  }
}
