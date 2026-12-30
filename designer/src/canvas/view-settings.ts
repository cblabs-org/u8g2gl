/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/view-settings.ts
 * Purpose: How the author looks at the canvas (ui_spec §8): the zoom, remembered
 *          in this browser for every project, and what the status bar says of
 *          it. Never part of a project: two people may look at one screen
 *          differently.
 * Description: The zoom chosen and the factor drawn are apart, since "fit"
 *              follows the panel. The canvas's stage (`selection/stage-view.ts`)
 *              draws the choice and reports the factor and the pixel under the
 *              pointer; the toolbar, the menu and the status bar each read the
 *              one they show. Storage that is missing, refuses, or holds
 *              something this release did not write gives a first visit's view.
 *
 * Exports:
 * - VIEW_KEY:      The storage key
 * - ViewSettings:  The canvas's view
 *
 *     - zoom:          The choice: fit, or a factor
 *     - drawnZoom:     The factor on the canvas
 *     - pointer:       The display's pixel under the pointer, if any
 *     - step():        Zoom one step in or out
 *     - canStep():     Whether there is a step that way
 */

import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';
import { FIT, ZOOMS, zoomStep, type ZoomDirection } from './canvas-zoom';

/** The storage key. */
export const VIEW_KEY = 'u8g2gl.canvas.view';

/** The factor drawn before a display's size is known. */
const FIRST_FACTOR = 4;

/** A pixel of the display. */
export interface DevicePixel {
  readonly x: number;
  readonly y: number;
}

/** The canvas's view, remembered in this browser. */
export class ViewSettings {
  /** The zoom chosen: {@link FIT}, or one of the listed factors. */
  readonly zoom: Observable<number>;
  /** The factor on the canvas now, which "fit" follows the panel to. */
  readonly drawnZoom = new Observable<number>(FIRST_FACTOR);
  /** The display's pixel under the pointer; undefined while it is elsewhere. */
  readonly pointer = new Observable<DevicePixel | undefined>(undefined, (a, b) => a?.x === b?.x && a?.y === b?.y);

  /** @param storage Where it is kept; the browser's `localStorage` by default. */
  constructor(storage: SettingStorage = browserStorage()) {
    const kept = readKept(storage);
    this.zoom = new Observable<number>(ZOOMS.find((zoom) => zoom === kept.zoom) ?? FIT);
    this.zoom.subscribe(() => writeKept(storage, { zoom: this.zoom.get() }));
  }

  /** @brief Zooms one step in or out from the factor drawn; at the last step, nothing. */
  step(direction: ZoomDirection): void {
    const next = zoomStep(this.drawnZoom.get(), direction);
    if (next !== undefined) this.zoom.set(next);
  }

  /** @brief Whether there is a step that way from the factor drawn. */
  canStep(direction: ZoomDirection): boolean {
    return zoomStep(this.drawnZoom.get(), direction) !== undefined;
  }
}

/** What is kept; every part may be missing or wrong. */
type Kept = Readonly<Record<string, unknown>>;

// readKept
// What this browser kept, or nothing.
function readKept(storage: SettingStorage): Kept {
  try {
    const kept: unknown = JSON.parse(storage?.getItem(VIEW_KEY) ?? 'null');
    return typeof kept === 'object' && kept !== null ? (kept as Kept) : {};
  } catch {
    return {};
  }
}

// writeKept
// Keeps the view; storage that refuses it only loses the memory.
function writeKept(storage: SettingStorage, kept: Kept): void {
  try {
    storage?.setItem(VIEW_KEY, JSON.stringify(kept));
  } catch {
    // Not remembered: the choice lasts the page.
  }
}
