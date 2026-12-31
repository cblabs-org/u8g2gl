/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/view-menu-items.ts
 * Purpose: What the menu bar's View holds (ui_spec §6): how the canvas is
 *          looked at, each entry with its key, and which panels show; and
 *          Save as PNG, for File. Apart from the
 *          component, so a test can check it without a browser.
 * Description: The entries are made when the menu opens, so each says whether
 *              it applies then.
 *
 * Exports:
 * - PictureSaver:   What Save as PNG needs
 * - ShellView:      What the menu shows and hides besides the canvas's view
 * - viewMenu():     The menu's entries
 * - pictureEntry(): Save as PNG, which is in the File menu
 * - viewNote():     What only the pointer does, for the menu's foot
 */

import { PIXEL_GRID_FROM, TILE_GRID_FROM } from '../canvas/canvas-grid';
import { FIT } from '../canvas/canvas-zoom';
import type { ViewSettings } from '../canvas/view-settings';
import type { Observable } from '../state/observable';
import type { MenuItem } from './menu-item';

/** The sizes a picture is saved at: image pixels to a display pixel. */
const PICTURE_SCALES = [1, 4, 8] as const;

/** What Save as PNG needs to know, and does. */
export interface PictureSaver {
  /** The size of the frame shown; undefined while there is none, or an old one. */
  readonly size: { readonly width: number; readonly height: number } | undefined;
  /** Whether some elements are hidden with the eye, which the picture shows. */
  readonly hiding: boolean;
  /** Saves the picture, each display pixel `scale` image pixels wide. */
  readonly save: (scale: number) => void;
}

/** What the menu shows and hides besides the canvas's own view. */
export interface ShellView {
  /** Whether every element's box is drawn. */
  readonly outlines: Observable<boolean>;
  /** Shows what the eye hid on the drawn screen; undefined when nothing is hidden. */
  readonly showHidden: (() => void) | undefined;
  /** The side panels, in the side bar's order. */
  readonly panels: ReadonlyArray<{ readonly id: string; readonly label: string; readonly open: boolean; readonly press: () => void }>;
  /** Puts the editor area's panels back where they started. */
  readonly resetLayout: () => void;
}

/**
 * @brief The View menu's entries as they apply now.
 *
 * @param view     The canvas's view, which they change.
 * @param shell    What else it shows and hides.
 * @param onChosen Called first, to give the canvas the keyboard.
 */
export function viewMenu(view: ViewSettings, shell: ShellView, onChosen: () => void): MenuItem[] {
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
  // grid
  // One grid's switch: on, but not to be seen at this zoom, its label says why.
  const grid = (id: string, label: string, setting: Observable<boolean>, from: number, startsGroup = false): MenuItem =>
    toggle(id, setting.get() && view.drawnZoom.get() < from ? `${label} (shows from ${from}×)` : label, setting, startsGroup);
  return [
    entry('zoomIn', 'Zoom in', '+', view.canStep(1), () => view.step(1)),
    entry('zoomOut', 'Zoom out', '-', view.canStep(-1), () => view.step(-1)),
    entry('fit', 'Fit to panel', '0', view.zoom.get() !== FIT, () => view.zoom.set(FIT)),
    grid('pixelGrid', 'Pixel grid', view.pixelGrid, PIXEL_GRID_FROM, true),
    grid('tileGrid', 'Tile grid', view.tileGrid, TILE_GRID_FROM),
    toggle('rulers', 'Rulers', view.rulers),
    toggle('outlines', 'Outlines', shell.outlines, true),
    {
      id: 'show-hidden',
      label: 'Show all hidden elements',
      disabled: shell.showHidden === undefined,
      onSelect: () => {
        onChosen();
        shell.showHidden?.();
      },
    },
    ...shell.panels.map(({ id, label, open, press }, index): MenuItem => ({ id: `panel-${id}`, label: `${label} panel`, checked: open, startsGroup: index === 0, onSelect: press })),
    { id: 'reset-layout', label: 'Reset layout', startsGroup: true, onSelect: shell.resetLayout },
  ];
}

/**
 * @brief Save as PNG, whose submenu is the sizes; with no frame to save, disabled.
 *
 * @param picture  How a picture of the screen is saved.
 * @param onChosen Called first, to give the canvas the keyboard.
 */
export function pictureEntry(picture: PictureSaver, onChosen: () => void): MenuItem {
  const { size } = picture;
  // The picture is of the device's screen, which knows nothing of the eye.
  const label = picture.hiding ? 'Save as PNG (with hidden elements)' : 'Save as PNG';
  const shared = { id: 'png', label, startsGroup: true };
  if (size === undefined) return { ...shared, disabled: true };
  return {
    ...shared,
    items: PICTURE_SCALES.map((scale) => ({
      id: `png${scale}`,
      label: `${scale}× (${size.width * scale} × ${size.height * scale} pixels)`,
      onSelect: () => {
        onChosen();
        picture.save(scale);
      },
    })),
  };
}

/**
 * @brief What only the pointer does, which an entry could not.
 * @param mac Whether to name a Mac's key.
 */
export function viewNote(mac: boolean): string {
  return `${mac ? '⌘' : 'Ctrl'} + scroll zooms about the pointer. Space + drag, or a drag with the middle button, pans.`;
}
