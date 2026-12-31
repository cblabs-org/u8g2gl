/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/canvas-rulers.ts
 * Purpose: The rulers along the top and left of the display (ui_spec §8), in
 *          the display's own pixels: a mark at each tile, numbers as often as
 *          they fit, the pixel under the pointer and the selection's extent.
 * Description: Two canvases over the canvas's stage, outside what it scrolls.
 *              Each lies just outside the display's panel, or at the stage's edge
 *              once the panel's own is scrolled past it, so it is always in
 *              view; and it is as long as the part of the display in view.
 *              They take no pointer events. Whatever they show, they are drawn
 *              once a frame at most.
 *
 * Exports:
 * - RULER_SIZE:     A ruler's thickness, in CSS pixels
 * - numberEvery():  How far apart the numbers are
 * - rulerMarks():   The marks on a stretch of a ruler
 * - RulerHost:      What the rulers measure
 * - CanvasRulers:   The two rulers
 *
 *     - dispose():     Take them off the page
 */

import type { Observable } from '../state/observable';
import { PIXEL_GRID_FROM, TILE } from './canvas-grid';
import type { ViewSettings } from './view-settings';

/** A ruler's thickness, in CSS pixels; the display's margin for it in styles.css must agree. */
export const RULER_SIZE = 18;

/** The display panel's edge past its pixels: its padding, border and shadow (`.canvas-frame` in styles.css). */
const PANEL_EDGE = 17;

/** The least room for a number, in CSS pixels, along each ruler: its width on one, its height on the other. */
const NUMBER_ROOM = { across: 28, down: 14 } as const;

const FACE = '#17191d';
const MARK = '#8b929e';
const NUMBER_FONT = '9px ui-sans-serif, system-ui, sans-serif';
/** The selection's blue (canvas-view.ts), clear enough to read the marks through. */
const SELECTION = 'rgba(79, 140, 255, 0.45)';
const POINTER = '#ffbf00';

/** One mark: the device pixel it is at, and what kind it is. */
export interface RulerMark {
  readonly at: number;
  readonly kind: 'number' | 'tile' | 'pixel';
}

/** A stretch of the display along one axis, in device pixels. */
interface Extent {
  readonly from: number;
  readonly size: number;
}

/**
 * @brief How many device pixels apart a ruler's numbers are: a tile, or two,
 *        four, … so each has `room` CSS pixels.
 */
export function numberEvery(zoom: number, room: number): number {
  let every = TILE;
  while (every * zoom < room) every *= 2;
  return every;
}

/**
 * @brief The marks from device pixel `from` up to `to`: a number or a plain
 *        mark at each tile, and one at each pixel once they are apart enough.
 */
export function rulerMarks(from: number, to: number, zoom: number, room: number): RulerMark[] {
  const every = numberEvery(zoom, room);
  const step = zoom >= PIXEL_GRID_FROM ? 1 : TILE;
  const marks: RulerMark[] = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
    marks.push({ at, kind: at % every === 0 ? 'number' : at % TILE === 0 ? 'tile' : 'pixel' });
  }
  return marks;
}

/** What the rulers measure. */
export interface RulerHost {
  /** What holds the stage and does not scroll: the rulers are placed in it. */
  readonly area: HTMLElement;
  /** The scrolling stage. */
  readonly stage: HTMLElement;
  /** The frame canvas, whose on-screen box is the display. */
  readonly frame: HTMLCanvasElement;
  /** The zoom, the pointer's pixel, and whether the rulers are on. */
  readonly settings: ViewSettings;
  /** The box round the selection, in device pixels. */
  readonly selection: Observable<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number } | undefined>;
  /** Whether the display is on the stage at all. */
  readonly shown: () => boolean;
}

/** The two rulers. */
export class CanvasRulers {
  private readonly host: RulerHost;
  private readonly top = document.createElement('canvas');
  private readonly left = document.createElement('canvas');
  private due: number | undefined;
  private readonly redraw = (): void => {
    this.due ??= requestAnimationFrame(() => {
      this.due = undefined;
      this.draw();
    });
  };
  private readonly resized = new ResizeObserver(this.redraw);
  private readonly unsubscribe: ReadonlyArray<() => void>;

  /** @param host What the rulers measure. */
  constructor(host: RulerHost) {
    this.host = host;
    for (const [canvas, name] of [[this.top, 'top'], [this.left, 'left']] as const) {
      canvas.className = `ruler ${name}`;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.hidden = true;
      host.area.append(canvas);
    }
    const { settings, stage, frame } = host;
    this.unsubscribe = [settings.rulers, settings.drawnZoom, settings.pointer, host.selection].map((shown) => shown.subscribe(this.redraw));
    stage.addEventListener('scroll', this.redraw, { passive: true });
    // The frame's box also goes, and comes back, with the gallery.
    this.resized.observe(stage);
    this.resized.observe(frame);
    this.redraw();
  }

  /** @brief Takes the rulers off the page. */
  dispose(): void {
    for (const off of this.unsubscribe) off();
    this.host.stage.removeEventListener('scroll', this.redraw);
    this.resized.disconnect();
    if (this.due !== undefined) cancelAnimationFrame(this.due);
    this.top.remove();
    this.left.remove();
  }

  // draw
  // Places both rulers beside what is in view of the display, and draws them.
  private draw(): void {
    const { stage, frame, settings } = this.host;
    const on = settings.rulers.get() && this.host.shown();
    this.top.hidden = this.left.hidden = !on;
    if (!on) return;

    // --- Step 1: Where the display is in the stage, and so each ruler ---
    const outer = stage.getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    const x = box.left - outer.left;
    const y = box.top - outer.top;
    const topAt = Math.max(0, y - PANEL_EDGE - RULER_SIZE);
    const leftAt = Math.max(0, x - PANEL_EDGE - RULER_SIZE);

    // --- Step 2: Each one's stretch in view, clear of the other where they would cross ---
    const zoom = box.width / (frame.width || 1);
    const pointer = settings.pointer.get();
    const selected = this.host.selection.get();
    this.drawOne(this.top, 'across', { x: Math.max(x, leftAt + RULER_SIZE), y: topAt }, Math.min(x + box.width, stage.clientWidth), x, zoom, pointer?.x, selected && { from: selected.x, size: selected.width });
    this.drawOne(this.left, 'down', { x: leftAt, y: Math.max(y, topAt + RULER_SIZE) }, Math.min(y + box.height, stage.clientHeight), y, zoom, pointer?.y, selected && { from: selected.y, size: selected.height });
  }

  // drawOne
  // One ruler, in CSS pixels along its own axis from where it starts.
  //   canvas    — the ruler
  //   axis      — along the top, or down the left
  //   place     — its top left corner in the stage
  //   end       — where it ends along its axis, in the stage
  //   zero      — where the display's pixel 0 is along it, in the stage
  //   zoom      — CSS pixels per device pixel, as drawn
  //   pointer   — the pixel under the pointer, if any
  //   selection — the selection's extent, if any
  private drawOne(canvas: HTMLCanvasElement, axis: 'across' | 'down', place: { readonly x: number; readonly y: number }, end: number, zero: number, zoom: number, pointer: number | undefined, selection: Extent | undefined): void {
    const across = axis === 'across';
    const start = across ? place.x : place.y;
    const length = Math.max(0, end - start);
    const ratio = window.devicePixelRatio || 1;

    // --- Step 1: Size and place it; setting the size also clears it ---
    const width = across ? length : RULER_SIZE;
    const height = across ? RULER_SIZE : length;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    Object.assign(canvas.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${width}px`, height: `${height}px` });
    const context = canvas.getContext('2d');
    if (context === null || length === 0) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    // --- Step 2: Along the axis, and in from the edge beside the display ---
    // On whole screen pixels, so a mark is crisp and never spills over.
    const along = (pixel: number): number => Math.round((zero + pixel * zoom - start) * ratio) / ratio;
    const bar = (from: number, thickness: number, reach: number): void => {
      if (across) context.fillRect(from, RULER_SIZE - reach, thickness, reach);
      else context.fillRect(RULER_SIZE - reach, from, reach, thickness);
    };
    context.fillStyle = FACE;
    bar(0, length, RULER_SIZE);
    if (selection !== undefined) {
      context.fillStyle = SELECTION;
      bar(along(selection.from), selection.size * zoom, RULER_SIZE);
    }

    // --- Step 3: The marks, each where its pixel begins ---
    context.font = NUMBER_FONT;
    context.textBaseline = 'top';
    context.fillStyle = MARK;
    const reach = { number: RULER_SIZE, tile: 6, pixel: 3 } as const;
    for (const mark of rulerMarks((start - zero) / zoom, (end - zero) / zoom, zoom, NUMBER_ROOM[axis])) {
      bar(along(mark.at), 1, reach[mark.kind]);
      if (mark.kind === 'number') context.fillText(String(mark.at), across ? along(mark.at) + 3 : 1, across ? 1 : along(mark.at) + 2);
    }

    // --- Step 4: The pointer's pixel, over them ---
    if (pointer !== undefined) {
      context.fillStyle = POINTER;
      bar(along(pointer), zoom, 6);
    }
  }
}
