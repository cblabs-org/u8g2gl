/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/selection/canvas-menu.ts
 * Purpose: When and where the canvas's right-click menu opens (ui_spec §8):
 *          a right-click on the display or the dark area round it, Control
 *          with a click on a Mac, and Shift+F10 or the Menu key for the
 *          selection.
 * Description: A right-click first selects what is under it, as a click would,
 *              unless that is already selected (`CanvasGestures.aim()`).
 *              Nothing opens during a drag, nor while the canvas shows
 *              something else than the screen being edited; the browser's own
 *              menu is left to controls that sit over the canvas.
 *
 * Exports:
 * - MenuRequest:   Where a menu was asked for, and on what
 * - MenuHost:      What the listeners read and call
 * - listenForMenu():  Start listening
 */

import type { CanvasGestures } from './canvas-gestures';

/** Where a menu was asked for, in viewport pixels, and whether on empty canvas. */
export interface MenuRequest {
  readonly x: number;
  readonly y: number;
  readonly empty: boolean;
}

/** What the listeners read and call, all owned elsewhere. */
export interface MenuHost {
  /** What scrolls: the display and the dark area round it. */
  readonly stage: HTMLElement;
  /** The element that has the canvas's keys. */
  readonly keys: HTMLElement;
  readonly gestures: Pick<CanvasGestures, 'aim' | 'menuPoint' | 'pressing'>;
  /** Whether the canvas shows the screen being edited. */
  readonly enabled: () => boolean;
  readonly open: (request: MenuRequest) => void;
}

/**
 * @brief Opens the canvas's menu when it is asked for.
 * @return Stops listening.
 */
export function listenForMenu(host: MenuHost): () => void {
  const onContextMenu = (event: MouseEvent): void => {
    if (!host.enabled() || (event.target instanceof Element && event.target.closest('button, a, input, select') !== null)) return;
    event.preventDefault();
    if (host.gestures.pressing) return;
    host.open({ x: event.clientX, y: event.clientY, empty: !host.gestures.aim(event.clientX, event.clientY) });
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
    if (!host.enabled() || host.gestures.pressing) return;
    event.preventDefault();
    host.open(host.gestures.menuPoint());
  };
  host.stage.addEventListener('contextmenu', onContextMenu);
  host.keys.addEventListener('keydown', onKeyDown);
  return () => {
    host.stage.removeEventListener('contextmenu', onContextMenu);
    host.keys.removeEventListener('keydown', onKeyDown);
  };
}
