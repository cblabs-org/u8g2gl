/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/editor-layout.test.ts
 * Purpose: What the editor area's layout is (ui_spec §6): a panel that is not
 *          on screen keeps its place among those that are, and a stored value
 *          is a sound layout or nothing at all.
 * Description: Pure functions over a tree, and in-memory storage.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import {
  BOTTOM_HEIGHT,
  defaultLayout,
  EDITOR_LAYOUT_KEY,
  forgetLayout,
  LAYOUT_VERSION,
  only,
  PANEL_IDS,
  panelsIn,
  placeOf,
  readLayout,
  split,
  withMissing,
  writeLayout,
  type LayoutNode,
  type PanelId,
} from '../../src/ui/editor-layout';

const tabs = (...ids: PanelId[]): LayoutNode => ({ tabs: ids });
const row = (...parts: ReadonlyArray<readonly [number, LayoutNode]>): LayoutNode => split('row', parts.map(([share, node]) => ({ share, node })));
const column = (...parts: ReadonlyArray<readonly [number, LayoutNode]>): LayoutNode => split('column', parts.map(([share, node]) => ({ share, node })));
const without = (layout: LayoutNode, ...gone: PanelId[]): LayoutNode | undefined => only(layout, new Set(PANEL_IDS.filter((id) => !gone.includes(id))));

/** The owner's: the canvas above the XML, and Problems below both. */
const STACKED = column([0.5, tabs('canvas')], [0.3, tabs('files')], [0.2, tabs('problems', 'output')]);
/** Files down the whole of the left, beside everything else. */
const FILES_LEFT = row([0.4, tabs('files')], [0.6, column([0.7, tabs('canvas')], [0.3, tabs('problems', 'output')])]);
/** Every panel apart. */
const APART = column([0.6, row([0.3, tabs('output')], [0.7, column([0.5, tabs('canvas')], [0.5, tabs('files')])])], [0.4, tabs('problems')]);
/** Files tabbed with the canvas. */
const TABBED = row([0.75, tabs('canvas', 'files')], [0.25, tabs('output', 'problems')]);
const LAYOUTS = { DEFAULT: defaultLayout(800), STACKED, FILES_LEFT, APART, TABBED };

/** Storage that holds one value under the layout's key, or nothing. */
function storageOf(value?: string): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const kept = new Map(value === undefined ? [] : [[EDITOR_LAYOUT_KEY, value]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, next) => void kept.set(key, next), removeItem: (key) => void kept.delete(key) };
}

// expectSame
// Two trees alike, their shares to within a thousandth.
function expectSame(actual: LayoutNode | undefined, expected: LayoutNode, message?: string): void {
  const rounded = (node: LayoutNode | undefined): unknown => JSON.parse(JSON.stringify(node ?? null, (key, value: unknown) => (key === 'share' ? Math.round((value as number) * 1000) : value)));
  expect(rounded(actual), message).toEqual(rounded(expected));
}

test('a first visit has the canvas beside the files, and Problems and Output at their height beneath', () => {
  expectSame(defaultLayout(1000), column([0.83, row([0.5, tabs('canvas')], [0.5, tabs('files')])], [0.17, tabs('problems', 'output')]));
  // An area too short for that height, or not measured yet, still shows both.
  for (const height of [0, 200, 2 * BOTTOM_HEIGHT]) expectSame(defaultLayout(height), column([0.75, row([0.5, tabs('canvas')], [0.5, tabs('files')])], [0.25, tabs('problems', 'output')]));
});

test('any panels taken away, in every layout, go back exactly where they were', () => {
  for (const [name, layout] of Object.entries(LAYOUTS)) {
    for (let mask = 1; mask < 2 ** PANEL_IDS.length; mask++) {
      const gone = PANEL_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
      const shown = without(layout, ...gone);
      const completed = withMissing(shown, layout);
      expect([...panelsIn(completed)].sort(), `${name} without ${gone.join(', ')}`).toEqual([...PANEL_IDS].sort());
      // One at a time is what a restart with no file open does, and its sizes must not drift.
      if (gone.length === 1) expectSame(completed, layout, `${name} without ${gone.join(', ')}`);
    }
  }
});

test('the place files open in is beside what they were beside, the canvas and Problems together if it was both', () => {
  const place = (layout: LayoutNode): unknown => {
    const found = placeOf(layout, 'files', without(layout, 'files') ?? layout);
    return found?.kind === 'beside' ? { ...found, share: Math.round(found.share * 1000) } : found;
  };
  expect(place(STACKED)).toMatchObject({ kind: 'beside', panels: ['canvas'], side: 'below', share: 375, alone: false });
  expect(place(FILES_LEFT)).toMatchObject({ kind: 'beside', panels: ['canvas', 'problems', 'output'], side: 'left', share: 400, alone: true });
  expect(place(TABBED)).toEqual({ kind: 'tab', panel: 'canvas', index: 1 });
});

test('with the canvas closed too, files still go where they can, and the canvas comes back in its place', () => {
  const shown = without(LAYOUTS.DEFAULT, 'canvas', 'files');
  expect(shown).toEqual(tabs('problems', 'output'));
  expect(placeOf(LAYOUTS.DEFAULT, 'files', shown ?? STACKED)).toMatchObject({ kind: 'beside', panels: ['problems', 'output'], side: 'above' });
  expectSame(withMissing(shown, LAYOUTS.DEFAULT), LAYOUTS.DEFAULT);
  expect(withMissing(undefined, STACKED)).toBe(STACKED);
});

test('rearranged with no file open, the files keep their place beside the canvas', () => {
  // Stacked, no file open; then Problems is dragged to the left of the canvas.
  const shown = row([0.25, tabs('problems', 'output')], [0.75, tabs('canvas')]);
  expectSame(withMissing(shown, STACKED), row([0.25, tabs('problems', 'output')], [0.75, column([0.625, tabs('canvas')], [0.375, tabs('files')])]));
});

test('what was written is read back, names no file, and can be forgotten', () => {
  for (const [name, layout] of Object.entries(LAYOUTS)) {
    const storage = storageOf();
    writeLayout(layout, storage);
    expectSame(readLayout(storage), layout, name);
    expect(JSON.parse(storage.getItem(EDITOR_LAYOUT_KEY) ?? '')).toMatchObject({ version: LAYOUT_VERSION });
    forgetLayout(storage);
    expect(storage.getItem(EDITOR_LAYOUT_KEY)).toBeNull();
    expect(readLayout(storage)).toBeUndefined();
  }
});

test('anything that is not a whole, sound layout of this version is no layout', () => {
  const stored = (layout: unknown, version: unknown = LAYOUT_VERSION): string => JSON.stringify({ version, layout });
  const whole = JSON.parse(JSON.stringify(STACKED)) as { split: string; parts: Array<{ share: unknown; node: unknown }> };
  const changed = (change: (copy: typeof whole) => void): string => {
    const copy = structuredClone(whole);
    change(copy);
    return stored(copy);
  };
  const deep = Array.from({ length: 5000 }).reduce<string>((inner) => `{"split":"row","parts":[{"share":0.5,"node":${inner}}]}`, '{"tabs":["canvas"]}');
  const bad: Record<string, string | undefined> = {
    nothing: undefined,
    empty: '',
    'half a value': stored(STACKED).slice(0, 40),
    null: 'null',
    number: '7',
    list: '[]',
    'no version': JSON.stringify({ layout: STACKED }),
    'another version': stored(STACKED, LAYOUT_VERSION + 1),
    'a version in words': stored(STACKED, String(LAYOUT_VERSION)),
    'no layout': stored(undefined),
    'no canvas': stored(column([0.5, tabs('files')], [0.5, tabs('problems', 'output')])),
    'no Problems': stored(column([0.5, tabs('canvas', 'files')], [0.5, tabs('output')])),
    'the canvas twice': stored(column([0.5, tabs('canvas', 'files')], [0.5, tabs('problems', 'output', 'canvas')])),
    'the canvas for Output': stored(column([0.5, tabs('canvas', 'files')], [0.5, tabs('problems', 'canvas')])),
    'an unknown panel': changed((copy) => (copy.parts[0] = { share: 0.5, node: { tabs: ['canvas', 'flow'] } })),
    "a panel's name from the prototype": changed((copy) => (copy.parts[0] = { share: 0.5, node: { tabs: ['toString'] } })),
    'a tab that is not a name': changed((copy) => (copy.parts[0] = { share: 0.5, node: { tabs: [7] } })),
    'an empty group': changed((copy) => (copy.parts[0] = { share: 0.5, node: { tabs: [] } })),
    'another direction': changed((copy) => (copy.split = 'diagonal')),
    'one part': stored({ split: 'row', parts: [{ share: 1, node: tabs(...PANEL_IDS) }] }),
    'a part that is null': stored({ split: 'row', parts: [null, null] }),
    'a share of nothing': changed((copy) => ((copy.parts[0] as { share: unknown }).share = 0)),
    'a negative share': changed((copy) => ((copy.parts[0] as { share: unknown }).share = -0.5)),
    'a share in pixels': changed((copy) => ((copy.parts[0] as { share: unknown }).share = 400)),
    'a share in words': changed((copy) => ((copy.parts[0] as { share: unknown }).share = '0.5')),
    'no share': changed((copy) => delete (copy.parts[0] as { share?: unknown }).share),
    "Dockview's own form": JSON.stringify({ grid: { root: { type: 'branch', data: [] } }, panels: {} }),
    'very deep': `{"version":${LAYOUT_VERSION},"layout":${deep}}`,
  };
  for (const [why, value] of Object.entries(bad)) expect(readLayout(storageOf(value)), why).toBeUndefined();
  expect(readLayout(storageOf(stored(STACKED))), 'and the sound one is read').toBeDefined();
});

test('storage that is missing or refuses is no error', () => {
  const refuse = (): never => {
    throw new Error('refused');
  };
  for (const storage of [null, { getItem: refuse, setItem: refuse, removeItem: refuse }]) {
    expect(readLayout(storage)).toBeUndefined();
    expect(() => writeLayout(STACKED, storage)).not.toThrow();
    expect(() => forgetLayout(storage)).not.toThrow();
  }
});
