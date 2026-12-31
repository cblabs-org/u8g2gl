/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/canvas-zoom.test.ts
 * Purpose: The canvas's zoom without a browser (ui_spec §8): the steps, the
 *          fit, scrolling and a pinch as steps, what is remembered, and that
 *          the View menu offers what applies.
 * Description: Pure functions and `ViewSettings` over a stand-in for
 *              `localStorage`.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { drawnScale, FIT, fitZoom, PinchSteps, WheelSteps, zoomStep } from '../../src/canvas/canvas-zoom';
import { VIEW_KEY, ViewSettings } from '../../src/canvas/view-settings';
import type { SettingStorage } from '../../src/state/setting-storage';
import { Observable } from '../../src/state/observable';
import { viewMenu, type ShellView } from '../../src/ui/view-menu-items';

// storageOf
// Storage that holds one value under the view's key, or nothing.
function storageOf(value?: string): NonNullable<SettingStorage> {
  const kept = new Map(value === undefined ? [] : [[VIEW_KEY, value]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, next) => void kept.set(key, next) };
}

test('a step is to the next listed factor, from a fitted one between them too, and stops at each end', () => {
  const up = [1, 2, 3, 4, 5, 6, 7, 8].map((zoom) => zoomStep(zoom, 1));
  expect(up).toEqual([2, 3, 4, 6, 6, 8, 8, undefined]);
  const down = [1, 2, 3, 4, 5, 6, 7, 8].map((zoom) => zoomStep(zoom, -1));
  expect(down).toEqual([undefined, 1, 2, 3, 4, 4, 6, 6]);
});

test('fit is the largest whole factor, never below 1 nor above 8', () => {
  expect(fitZoom({ width: 128, height: 64 }, { width: 700, height: 700 })).toBe(5);
  expect(fitZoom({ width: 128, height: 64 }, { width: 700, height: 200 })).toBe(3);
  expect(fitZoom({ width: 256, height: 64 }, { width: 100, height: 100 })).toBe(1);
  expect(fitZoom({ width: 8, height: 8 }, { width: 1000, height: 1000 })).toBe(8);
});

test('every display pixel is a whole number of screen pixels, at any density', () => {
  for (const ratio of [1, 1.25, 1.5, 1.75, 2, 3]) {
    for (let zoom = 1; zoom <= 8; zoom += 1) {
      const screen = drawnScale(zoom, ratio) * ratio;
      expect(screen, `${zoom}× at ${ratio}`).toBeCloseTo(Math.round(screen), 9);
      expect(Math.abs(screen - zoom * ratio), `${zoom}× at ${ratio}`).toBeLessThanOrEqual(0.5);
      if (Number.isInteger(ratio)) expect(drawnScale(zoom, ratio)).toBe(zoom);
    }
  }
  // 5× at 1.5 is drawn at 5⅓, which does not fit where 5 would.
  expect(fitZoom({ width: 128, height: 64 }, { width: 660, height: 700 })).toBe(5);
  expect(fitZoom({ width: 128, height: 64 }, { width: 660, height: 700 }, 1.5)).toBe(4);
});

test('a wheel notch is one step, in pixels or in lines, and up zooms in', () => {
  const steps = new WheelSteps();
  expect(steps.add(-100, 0, 0)).toBe(1);
  expect(steps.add(-120, 0, 100)).toBe(1);
  expect(steps.add(3, 1, 200)).toBe(-1);
});

test('small scrolls add up to a step; turning back starts afresh; a flick does not run the range', () => {
  const steps = new WheelSteps();
  expect([1, 2, 3].map((n) => steps.add(-10, 0, n))).toEqual([undefined, undefined, undefined]);
  expect(steps.add(-10, 0, 4)).toBe(1);
  expect(steps.add(-90, 0, 20), 'within the rest after a step').toBeUndefined();
  expect(steps.add(-30, 0, 100)).toBeUndefined();
  expect(steps.add(30, 0, 101), 'turned back').toBeUndefined();
  expect(steps.add(10, 0, 102)).toBe(-1);
});

test('a pinch steps as its scale grows and shrinks', () => {
  const pinch = new PinchSteps();
  expect([1.1, 1.3, 1.45, 1.6, 2.1].map((scale) => pinch.to(scale))).toEqual([undefined, undefined, 1, undefined, 1]);
  expect([1.8, 1.4].map((scale) => pinch.to(scale))).toEqual([undefined, -1]);
});

test('the zoom is remembered; nothing kept, or anything else, is fit', () => {
  const storage = storageOf();
  const view = new ViewSettings(storage);
  expect(view.zoom.get()).toBe(FIT);
  view.zoom.set(6);
  expect(new ViewSettings(storage).zoom.get()).toBe(6);
  for (const kept of ['', '{', 'null', '7', '[]', '{}', '{"zoom":5}', '{"zoom":"4"}', '{"zoom":99}']) {
    expect(new ViewSettings(storageOf(kept)).zoom.get(), kept).toBe(FIT);
  }
});

test('the grids and rulers are remembered; a first visit has them all', () => {
  const storage = storageOf();
  const shown = (view: ViewSettings): boolean[] => [view.pixelGrid.get(), view.tileGrid.get(), view.rulers.get()];
  const view = new ViewSettings(storage);
  expect(shown(view)).toEqual([true, true, true]);
  view.tileGrid.set(false);
  view.rulers.set(false);
  expect(shown(new ViewSettings(storage))).toEqual([true, false, false]);
  expect(shown(new ViewSettings(storageOf('{"pixelGrid":"no","tileGrid":1,"rulers":"on"}')))).toEqual([true, true, true]);
});

test('storage that is missing or refuses is no error', () => {
  const refuse = (): never => {
    throw new Error('refused');
  };
  for (const storage of [null, { getItem: refuse, setItem: refuse }] as SettingStorage[]) {
    const view = new ViewSettings(storage);
    view.zoom.set(3);
    expect(view.zoom.get()).toBe(3);
  }
});

/** What the View menu shows and hides besides the canvas's view: one panel open, nothing hidden. */
const SHELL: ShellView = {
  outlines: new Observable(false),
  showHidden: undefined,
  panels: [{ id: 'explorer', label: 'Project', open: true, press: () => undefined }],
  resetLayout: () => undefined,
};

test('the View menu switches outlines and panels, and shows what is hidden only when something is', () => {
  const shown: string[] = [];
  const item = (id: string, shell = SHELL) => viewMenu(new ViewSettings(null), shell, () => {}).find((entry) => entry.id === id)!;
  expect(item('outlines').checked).toBe(false);
  item('outlines').onSelect?.();
  expect(item('outlines').checked).toBe(true);
  expect(item('panel-explorer')).toMatchObject({ label: 'Project panel', checked: true });
  expect(item('show-hidden').disabled).toBe(true);
  const hiding = item('show-hidden', { ...SHELL, showHidden: () => shown.push('all') });
  expect(hiding.disabled).toBe(false);
  hiding.onSelect?.();
  expect(shown).toEqual(['all']);
});

test('the View menu zooms, and says what does not apply at each end', () => {
  const view = new ViewSettings(null);
  const item = (id: string) => viewMenu(view, SHELL, () => {}).find((entry) => entry.id === id)!;
  expect(item('fit').disabled, 'already fitted').toBe(true);
  view.drawnZoom.set(8);
  expect(item('zoomIn').disabled).toBe(true);
  item('zoomOut').onSelect?.();
  expect(view.zoom.get()).toBe(6);
  item('fit').onSelect?.();
  expect(view.zoom.get()).toBe(FIT);
  view.drawnZoom.set(1);
  expect(item('zoomOut').disabled).toBe(true);
  // The pixel grid is on, but not to be seen at 1×; switched off, there is nothing to explain.
  expect(item('pixelGrid')).toMatchObject({ checked: true, label: 'Pixel grid (shows from 4×)' });
  item('pixelGrid').onSelect?.();
  expect(item('pixelGrid')).toMatchObject({ checked: false, label: 'Pixel grid' });
  expect(item('tileGrid').label).toBe('Tile grid (shows from 3×)');
  view.drawnZoom.set(3);
  expect(item('tileGrid').label).toBe('Tile grid');
  item('tileGrid').onSelect?.();
  item('rulers').onSelect?.();
  expect([view.tileGrid.get(), view.rulers.get()]).toEqual([false, false]);
});
