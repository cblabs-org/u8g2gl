/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/view-menu-items.ts
 * Purpose: What the canvas toolbar's View menu holds (ui_spec §8): how the
 *          canvas is looked at, each entry with its key. Apart from the
 *          component, so a test can check it without a browser.
 * Description: The entries are made when the menu opens, so each says whether
 *              it applies then.
 *
 * Exports:
 * - viewMenu():  The menu's entries
 * - viewNote():  What only the pointer does, for the menu's foot
 */

import { PIXEL_GRID_FROM } from '../canvas/canvas-grid';
import { FIT } from '../canvas/canvas-zoom';
import type { ViewSettings } from '../canvas/view-settings';
import type { Observable } from '../state/observable';
import type { MenuItem } from './menu-item';

/**
 * @brief The View menu's entries as they apply now.
 *
 * @param view     The canvas's view, which they change.
 * @param onChosen Called first, to give the canvas the keyboard.
 */
export function viewMenu(view: ViewSettings, onChosen: () => void): MenuItem[] {
  // entry
  // One action's entry.
  const entry = (id: string, label: string, keys: string, enabled: boolean, run: () => void): MenuItem => ({
    id,
    label,
    keys,
    disabled: !enabled,
    onSelect: () => {
      onChosen();
      run();
    },
  });
  // toggle
  // One switch's entry.
  const toggle = (id: string, label: string, setting: Observable<boolean>, startsGroup = false): MenuItem => ({
    id,
    label,
    checked: setting.get(),
    startsGroup,
    onSelect: () => {
      onChosen();
      setting.set(!setting.get());
    },
  });
  // On, but not to be seen at this zoom: the label says why.
  const waiting = view.pixelGrid.get() && view.drawnZoom.get() < PIXEL_GRID_FROM;
  return [
    entry('zoomIn', 'Zoom in', '+', view.canStep(1), () => view.step(1)),
    entry('zoomOut', 'Zoom out', '-', view.canStep(-1), () => view.step(-1)),
    entry('fit', 'Fit to panel', '0', view.zoom.get() !== FIT, () => view.zoom.set(FIT)),
    toggle('pixelGrid', waiting ? `Pixel grid (shows from ${PIXEL_GRID_FROM}×)` : 'Pixel grid', view.pixelGrid, true),
    toggle('tileGrid', 'Tile grid (8 pixels)', view.tileGrid),
    toggle('rulers', 'Rulers', view.rulers),
  ];
}

/**
 * @brief What only the pointer does, which an entry could not.
 * @param mac Whether to name a Mac's key.
 */
export function viewNote(mac: boolean): string {
  return `${mac ? '⌘' : 'Ctrl'} + scroll zooms about the pointer. Space + drag, or a drag with the middle button, pans.`;
}
