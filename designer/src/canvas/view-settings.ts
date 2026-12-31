/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/view-settings.ts
 * Purpose: How the author looks at the canvas (ui_spec §8): the zoom, the two
 *          grids and the rulers, remembered in this browser for every project,
 *          and what the status bar says of the view. Never part of a project: two people may look at one screen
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
 *     - pixelGrid, tileGrid, rulers:  What is shown over and round the display
 *     - drawnZoom:     The factor on the canvas
 *     - pointer:       The display's pixel under the pointer, if any
 *     - step():        Zoom one step in or out
 *     - canStep():     Whether there is a step that way
 */

import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';
import { FIT, ZOOMS, zoomStep, type ZoomDirection } from './canvas-zoom';

/** The storage key. `u8g2gl.canvas.view`, before 1.1.1, kept the older defaults as if they were chosen. */
export const VIEW_KEY = 'u8g2gl.canvas-view';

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
  /** Whether the pixel grid is on; it shows only from 4×. */
  readonly pixelGrid: Observable<boolean>;
  /** Whether the 8-pixel tile grid is on. */
  readonly tileGrid: Observable<boolean>;
  /** Whether the rulers are on. */
  readonly rulers: Observable<boolean>;
  /** The factor on the canvas now, which "fit" follows the panel to. */
  readonly drawnZoom = new Observable<number>(FIRST_FACTOR);
  /** The display's pixel under the pointer; undefined while it is elsewhere. */
  readonly pointer = new Observable<DevicePixel | undefined>(undefined, (a, b) => a?.x === b?.x && a?.y === b?.y);

  /** @param storage Where it is kept; the browser's `localStorage` by default. */
  constructor(storage: SettingStorage = browserStorage()) {
    const kept = readKept(storage);
    this.zoom = new Observable<number>(ZOOMS.find((zoom) => zoom === kept.zoom) ?? FIT);
    // All on until turned off: a new author sees where things are at once.
    this.pixelGrid = new Observable(kept.pixelGrid !== false);
    this.tileGrid = new Observable(kept.tileGrid !== false);
    this.rulers = new Observable(kept.rulers !== false);
    const { zoom, pixelGrid, tileGrid, rulers } = this;
    const keep = (): void => writeKept(storage, { zoom: zoom.get(), pixelGrid: pixelGrid.get(), tileGrid: tileGrid.get(), rulers: rulers.get() });
    for (const setting of [zoom, pixelGrid, tileGrid, rulers]) setting.subscribe(keep);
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
