/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/selection/stage-view.ts
 * Purpose: Zooming and panning the canvas (ui_spec §8). ⌘ or Ctrl and a scroll,
 *          or a pinch, zooms about the pointer; plain +, - and 0 zoom about the
 *          middle; Space and a drag, or a drag with the middle button, pans.
 *          None of it edits or selects.
 * Description: The canvas's stage scrolls as any page does, so a pan is a
 *              scroll and goes only as far as there is display to see. A zoom
 *              resizes the frame, then scrolls so the point it was about is
 *              where it was; a display smaller than the stage stays centred.
 *
 *              It listens on the stage in the capture phase, before the
 *              gestures (`canvas-gestures.ts`) and the clicks beside the
 *              display (`stage-clicks.ts`), so a press that pans never reaches
 *              them. During one of their presses it does nothing. The keys are
 *              the canvas's while it has the keyboard, or while nothing has it
 *              and the pointer is on the stage; none has a modifier, so the
 *              browser keeps its own page zoom.
 *
 *              Safari reports a trackpad's pinch as gesture events of its own;
 *              the other browsers as a scroll with Ctrl.
 *
 * Exports:
 * - StageViewHost:  What is zoomed, and when
 * - StageView:      One canvas stage's zoom and pan
 *
 *     - refresh():      Draw at the zoom chosen: the display or the space for it changed
 *     - dispose():      Remove the listeners
 */

import { FIT, fitZoom, PinchSteps, WheelSteps, type ZoomDirection } from '../canvas/canvas-zoom';
import { RULER_SIZE } from '../canvas/canvas-rulers';
import type { DevicePixel, ViewSettings } from '../canvas/view-settings';

/** What is zoomed, and when. */
export interface StageViewHost {
  /** The scrolling area the display is centred in. */
  readonly stage: HTMLElement;
  /** The element round the frame that has the canvas's keyboard. */
  readonly keys: HTMLElement;
  /** The frame canvas, whose on-screen box is the display. */
  readonly frame: HTMLCanvasElement;
  /** The zoom, and what is reported of it. */
  readonly settings: ViewSettings;
  /** The display's size; undefined before one is drawn. */
  readonly display: () => { readonly width: number; readonly height: number } | undefined;
  /** Draws the frame at a factor. */
  readonly draw: (zoom: number) => void;
  /** Whether a press on the canvas is in progress, whose drag a zoom would disturb. */
  readonly pressing: () => boolean;
  /** Whether the display is on the stage at all. */
  readonly shown: () => boolean;
}

/** A point on the page, in CSS pixels. */
interface PagePoint {
  readonly x: number;
  readonly y: number;
}

/** A pan in progress. */
interface Pan {
  readonly pointer: number;
  readonly from: PagePoint;
  readonly left: number;
  readonly top: number;
}

/** Safari's pinch event, which the DOM's types leave out. */
interface PinchEvent extends UIEvent {
  readonly scale: number;
  readonly clientX: number;
  readonly clientY: number;
}

/** CSS pixels kept clear round a display that fits, over both sides. */
const FIT_CLEARANCE = 40;

/** The middle mouse button, in an event's `button`. */
const MIDDLE = 1;

/** One canvas stage's zoom and pan. */
export class StageView {
  private readonly host: StageViewHost;
  private readonly wheelSteps = new WheelSteps();
  private pinch: PinchSteps | undefined;
  private pan: Pan | undefined;
  private spaceHeld = false;
  /** Where the pointer last was over the stage. */
  private pointer: PagePoint | undefined;
  /** What the next zoom keeps in place; the stage's middle when undefined. */
  private about: PagePoint | undefined;
  /** The report of the pointer's pixel that is due, if any. */
  private report: number | undefined;
  private readonly stop = new AbortController();
  private readonly resized: ResizeObserver;
  private readonly unsubscribe: ReadonlyArray<() => void>;

  /** @param host What is zoomed, and when. */
  constructor(host: StageViewHost) {
    this.host = host;
    const { signal } = this.stop;
    const { stage } = host;

    // --- Step 1: Before the gestures and the clicks beside the display see them ---
    stage.addEventListener('pointerdown', (event) => this.down(event), { capture: true, signal });
    stage.addEventListener('pointermove', (event) => this.move(event), { capture: true, signal });
    stage.addEventListener('pointerup', (event) => this.up(event), { capture: true, signal });
    stage.addEventListener('pointercancel', (event) => this.up(event), { capture: true, signal });
    stage.addEventListener('pointerleave', () => this.track(undefined), { signal });
    stage.addEventListener('scroll', () => this.reportPointer(), { signal, passive: true });

    // --- Step 2: Zooming; not passive, or the browser would zoom the page too ---
    stage.addEventListener('wheel', (event) => this.wheel(event), { passive: false, signal });
    stage.addEventListener('gesturestart', (event) => this.pinched(event as PinchEvent, new PinchSteps()), { signal });
    stage.addEventListener('gesturechange', (event) => this.pinched(event as PinchEvent, this.pinch), { signal });
    stage.addEventListener('gestureend', (event) => this.pinched(event as PinchEvent, undefined), { signal });

    // --- Step 3: The middle button's own meanings: scrolling by itself, and paste on Linux ---
    for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) {
      stage.addEventListener(type, (event) => {
        if (event.button === MIDDLE) event.preventDefault();
      }, { signal });
    }

    // --- Step 4: The keys, from the window: nothing may have the focus ---
    window.addEventListener('keydown', (event) => this.key(event), { signal });
    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space') this.holdSpace(false);
    }, { signal });
    window.addEventListener('blur', () => this.holdSpace(false), { signal });

    // --- Step 5: Whatever changes the zoom or the space for it ---
    this.unsubscribe = [host.settings.zoom.subscribe(() => this.zoomed()), host.settings.rulers.subscribe(() => this.zoomed())];
    this.resized = new ResizeObserver(() => this.refresh());
    this.resized.observe(stage);
    this.refresh();
  }

  /** @brief Draws at the zoom chosen, for when the display or the space for it changed. */
  refresh(): void {
    const { settings, stage } = this.host;
    const display = this.host.display();
    const chosen = settings.zoom.get();
    // The rulers take room from the display, on two sides (styles.css).
    const rulers = settings.rulers.get();
    stage.classList.toggle('with-rulers', rulers);
    const clear = FIT_CLEARANCE + (rulers ? RULER_SIZE : 0);
    const room = { width: stage.clientWidth - clear, height: stage.clientHeight - clear };
    const factor = chosen !== FIT ? chosen : display === undefined ? settings.drawnZoom.get() : fitZoom(display, room, window.devicePixelRatio || 1);
    this.host.draw(factor);
    this.align();
    settings.drawnZoom.set(factor);
    this.reportPointer();
  }

  /** @brief Removes every listener. */
  dispose(): void {
    this.stop.abort();
    for (const off of this.unsubscribe) off();
    this.resized.disconnect();
    if (this.report !== undefined) cancelAnimationFrame(this.report);
    this.host.stage.classList.remove('can-pan', 'panning');
    this.host.settings.pointer.set(undefined);
  }

  // align
  // Moves the frame by less than a screen pixel so it starts on a whole one.
  // Centred, it may start part-way through one, where the browser and the grid
  // can each round the display's pixels another way.
  private align(): void {
    const { frame, keys } = this.host;
    const ratio = window.devicePixelRatio || 1;
    keys.style.left = keys.style.top = '0px';
    const { left, top } = frame.getBoundingClientRect();
    keys.style.left = `${(Math.round(left * ratio) - left * ratio) / ratio}px`;
    keys.style.top = `${(Math.round(top * ratio) - top * ratio) / ratio}px`;
  }

  // zoomed
  // Draws the new choice, then scrolls so the display's point that was at the
  // zoom's centre is there again, as far as the stage scrolls.
  private zoomed(): void {
    const { stage, frame } = this.host;
    if (!this.host.shown()) {
      this.refresh();
      return;
    }
    const box = stage.getBoundingClientRect();
    const about = this.about ?? { x: box.left + stage.clientWidth / 2, y: box.top + stage.clientHeight / 2 };
    const before = frame.getBoundingClientRect();
    const across = (about.x - before.left) / (before.width || 1);
    const down = (about.y - before.top) / (before.height || 1);
    this.refresh();
    const after = frame.getBoundingClientRect();
    stage.scrollLeft += after.left + across * after.width - about.x;
    stage.scrollTop += after.top + down * after.height - about.y;
  }

  // step
  // One step in or out about a point, or about the stage's middle.
  private step(direction: ZoomDirection, about?: PagePoint): void {
    this.about = about;
    this.host.settings.step(direction);
    this.about = undefined;
  }

  // busy
  // Whether a press is in progress that a zoom or a pan would disturb.
  private busy(): boolean {
    return this.host.pressing() || this.pan !== undefined;
  }

  // wheel
  // With ⌘ or Ctrl a scroll zooms, as a pinch does in most browsers; without,
  // the stage scrolls as ever. The page never zooms from here, even mid-drag.
  private wheel(event: WheelEvent): void {
    if (!(event.ctrlKey || event.metaKey) || !this.host.shown()) return;
    event.preventDefault();
    if (this.busy() || event.buttons !== 0 || this.pinch !== undefined) return;
    const direction = this.wheelSteps.add(event.deltaY, event.deltaMode, event.timeStamp);
    if (direction !== undefined) this.step(direction, { x: event.clientX, y: event.clientY });
  }

  // pinched
  // Safari's pinch, from its start to its end.
  //   event — the gesture event
  //   pinch — the steps counted so far; undefined once it is over
  private pinched(event: PinchEvent, pinch: PinchSteps | undefined): void {
    this.pinch = pinch;
    if (!this.host.shown()) return;
    event.preventDefault();
    if (pinch === undefined || this.busy()) return;
    const direction = pinch.to(event.scale);
    if (direction !== undefined) this.step(direction, { x: event.clientX, y: event.clientY });
  }

  // key
  // Plain +, - and 0 zoom; Space makes the next press a pan. With the canvas's
  // keyboard, or with nobody's while the pointer is over the stage.
  private key(event: KeyboardEvent): void {
    const ours = event.target === this.host.keys || (event.target === document.body && this.pointer !== undefined);
    if (!ours || event.defaultPrevented || !this.host.shown() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      event.preventDefault(); // or the stage would scroll a page
      if (!event.repeat && !this.busy()) this.holdSpace(true);
      return;
    }
    // Without Shift the + key types =, on the layouts that share them.
    const direction = event.key === '+' || event.key === '=' ? 1 : event.key === '-' ? -1 : undefined;
    if (direction === undefined && event.key !== '0') return;
    event.preventDefault();
    if (this.busy()) return;
    if (direction === undefined) this.host.settings.zoom.set(FIT);
    else this.step(direction);
  }

  // holdSpace
  // Space went down or up: the cursor says a press would pan.
  private holdSpace(held: boolean): void {
    this.spaceHeld = held;
    this.host.stage.classList.toggle('can-pan', held);
  }

  // down
  // A press that pans is taken before anything else sees it; the canvas gets
  // the keyboard, as from any press on it.
  private down(event: PointerEvent): void {
    const pans = event.button === MIDDLE || (event.button === 0 && this.spaceHeld);
    if (!pans || !this.host.shown()) return;
    event.stopImmediatePropagation();
    if (this.busy()) return;
    const { stage } = this.host;
    this.pan = { pointer: event.pointerId, from: { x: event.clientX, y: event.clientY }, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('panning');
    this.host.keys.focus({ preventScroll: true });
  }

  // move
  // Follows the pointer; while it pans, nothing else hears of it.
  private move(event: PointerEvent): void {
    this.track({ x: event.clientX, y: event.clientY });
    const pan = this.pan;
    if (pan === undefined || event.pointerId !== pan.pointer) return;
    event.stopImmediatePropagation();
    this.host.stage.scrollLeft = pan.left - (event.clientX - pan.from.x);
    this.host.stage.scrollTop = pan.top - (event.clientY - pan.from.y);
  }

  // up
  // The release, or the browser taking the pointer, ends a pan.
  private up(event: PointerEvent): void {
    if (this.pan === undefined || event.pointerId !== this.pan.pointer) return;
    event.stopImmediatePropagation();
    this.pan = undefined;
    this.host.stage.classList.remove('panning');
  }

  // track
  // Where the pointer is now; undefined once it has left the stage.
  private track(at: PagePoint | undefined): void {
    this.pointer = at;
    this.reportPointer();
  }

  // reportPointer
  // Reports the pixel under the pointer, once a frame at most: a drag sends
  // events far faster, and measuring the frame's box makes the browser lay out.
  private reportPointer(): void {
    this.report ??= requestAnimationFrame(() => {
      this.report = undefined;
      this.host.settings.pointer.set(this.pixelUnder());
    });
  }

  // pixelUnder
  // The display's pixel under the pointer, or undefined off the display.
  private pixelUnder(): DevicePixel | undefined {
    const display = this.host.display();
    if (this.pointer === undefined || display === undefined || !this.host.shown()) return undefined;
    const box = this.host.frame.getBoundingClientRect();
    const x = Math.floor(((this.pointer.x - box.left) * display.width) / (box.width || 1));
    const y = Math.floor(((this.pointer.y - box.top) * display.height) / (box.height || 1));
    return x >= 0 && y >= 0 && x < display.width && y < display.height ? { x, y } : undefined;
  }
}
