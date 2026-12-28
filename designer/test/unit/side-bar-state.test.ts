/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/side-bar-state.test.ts
 * Purpose: The side bar's rules that need no browser (ui_spec §6): what a
 *          press does, and that a browser with no memory, or a wrong one,
 *          opens as a first visit does.
 * Description: Pure functions, over a stand-in for `localStorage`.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import type { SettingStorage } from '../../src/state/setting-storage';
import { pressView, readSideBar, SIDE_BAR_KEY, writeSideBar } from '../../src/ui/side-bar-state';

const FIRST_VISIT = { view: 'explorer', open: true };

// storageOf
// Storage that holds one value under the side bar's key, or nothing.
function storageOf(value?: string): NonNullable<SettingStorage> {
  const kept = new Map(value === undefined ? [] : [[SIDE_BAR_KEY, value]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, next) => void kept.set(key, next) };
}

test('pressing the open view closes it; pressing it again, or another, opens it', () => {
  const closed = pressView({ view: 'palette', open: true }, 'palette');
  expect(closed).toEqual({ view: 'palette', open: false });
  expect(pressView(closed, 'palette')).toEqual({ view: 'palette', open: true });
  expect(pressView(closed, 'fonts')).toEqual({ view: 'fonts', open: true });
  expect(pressView({ view: 'palette', open: true }, 'fonts')).toEqual({ view: 'fonts', open: true });
});

test('what was written is read back', () => {
  const storage = storageOf();
  writeSideBar({ view: 'samples', open: false }, storage);
  expect(readSideBar(storage)).toEqual({ view: 'samples', open: false });
});

test('nothing kept, and anything this release did not write, opens as a first visit', () => {
  for (const kept of [undefined, '', '{', 'null', '7', '[]', '{}', '{"view":"flow","open":true}', '{"view":"toString","open":true}', '{"view":"fonts"}', '{"view":"fonts","open":"no"}']) {
    expect(readSideBar(storageOf(kept)), String(kept)).toEqual(FIRST_VISIT);
  }
});

test('storage that is missing or refuses is no error', () => {
  const refusing: SettingStorage = {
    getItem: () => {
      throw new Error('refused');
    },
    setItem: () => {
      throw new Error('refused');
    },
  };
  for (const storage of [undefined, refusing] as SettingStorage[]) {
    expect(readSideBar(storage)).toEqual(FIRST_VISIT);
    expect(() => writeSideBar(FIRST_VISIT as Parameters<typeof writeSideBar>[0], storage)).not.toThrow();
  }
});
