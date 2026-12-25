/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/selection/stage-clicks.ts
 * Purpose: Plain clicks on the dark area round the display (ui_spec §8):
 *          clicking beside a drawing to deselect is what every drawing tool
 *          does, so an author tries it here, and it must not be the one part
 *          of the canvas that ignores them (U-2).
 * Description: Listens on the canvas's stage for a press and release of the
 *              primary button, both on the dark area itself, with no modifier
 *              and less than a drag's travel between them. Everything else
 *              there is somebody else's: the frame has its own gestures
 *              (`canvas-gestures.ts`), a banner or a note its own buttons, and
 *              the scrollbars belong to the browser, which reports a press on
 *              one as a press on the stage. A drag that starts on the dark
 *              area does nothing, and writes nothing.
 *
 * Exports:
 * - StageClickHost:  What is listened to, and what a click does
 * - StageClicks:     The clicks on one canvas's stage
 *
 *     - dispose():       Remove the listeners
 */

import { MARQUEE_THRESHOLD } from './canvas-gestures';

/** What is listened to, and what a click does. */
export interface StageClickHost {
  /** The scrolling area the display is centred in. */
  readonly stage: HTMLElement;
  /** The box round the display's frame, whose uncovered parts are dark area too. */
  readonly surround: HTMLElement;
  /** Whether a click means anything now: not while the canvas shows something other than the edited screen. */
  readonly enabled: () => boolean;
  /** A plain click landed on the dark area. */
  readonly onClick: () => void;
}

/** The clicks on one canvas's stage. */
export class StageClicks {
  private readonly host: StageClickHost;
  /** Where the press in progress began; undefined with none, or once it is a drag. */
  private press: { readonly x: number; readonly y: number } | undefined;
  private readonly listeners: ReadonlyArray<[keyof HTMLElementEventMap, (event: never) => void]>;

  /** @param host What is listened to, and what a click does. */
  constructor(host: StageClickHost) {
    this.host = host;
    this.listeners = [
      ['pointerdown', (event: PointerEvent) => this.down(event)],
      ['pointermove', (event: PointerEvent) => this.move(event)],
      ['pointerup', (event: PointerEvent) => this.up(event)],
      ['pointercancel', () => this.drop()],
      ['pointerleave', () => this.drop()],
    ];
    for (const [type, listener] of this.listeners) host.stage.addEventListener(type, listener as EventListener);
  }

  /** @brief Removes every listener. */
  dispose(): void {
    for (const [type, listener] of this.listeners) this.host.stage.removeEventListener(type, listener as EventListener);
  }

  // down
  // A plain press on the dark area may become a click; any other press ends one.
  private down(event: PointerEvent): void {
    const plain = event.button === 0 && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
    this.press = plain && this.host.enabled() && this.isDark(event) ? { x: event.clientX, y: event.clientY } : undefined;
  }

  // move
  // Past a click's travel the press is a drag, even if it comes back.
  private move(event: PointerEvent): void {
    if (this.press !== undefined && Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y) >= MARQUEE_THRESHOLD) this.drop();
  }

  // up
  // The release makes the click.
  private up(event: PointerEvent): void {
    const clicked = this.press !== undefined && this.isDark(event);
    this.drop();
    if (clicked) this.host.onClick();
  }

  // drop
  // Forgets the press in progress.
  private drop(): void {
    this.press = undefined;
  }

  // isDark
  // Whether an event is on the dark area: on the stage or the display's
  // surround themselves, not on what they hold, nor on the stage's scrollbars,
  // which lie outside its client box.
  private isDark(event: PointerEvent): boolean {
    const { stage, surround } = this.host;
    if (event.target !== stage && event.target !== surround) return false;
    const box = stage.getBoundingClientRect();
    return event.clientX - box.left - stage.clientLeft < stage.clientWidth && event.clientY - box.top - stage.clientTop < stage.clientHeight;
  }
}
