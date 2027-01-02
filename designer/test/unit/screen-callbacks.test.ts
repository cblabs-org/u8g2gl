/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/screen-callbacks.test.ts
 * Purpose: The functions a screen names for opening and closing, as the panel
 *          reads and writes them.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { screenCallbackEdits, screenCallbacksOf } from '../../src/panel/screen-callbacks';

const FILE = 'screens/screen_home.xml';
const SCREEN = '<screen name="home">\n  <view>\n  </view>\n</screen>\n';
const edited = (text: string, attribute: string, name: string): string => applyEdits(text, screenCallbackEdits(text, FILE, attribute, name));
const names = (text: string): string[] => screenCallbacksOf(parseCst(text, FILE).cst).map((row) => `${row.when}:${row.name}`);

test('both are offered, and written, changed and removed on the screen itself', () => {
  expect(names(SCREEN)).toEqual(['open:', 'close:']);
  const open = edited(SCREEN, 'on_open', 'start_scan');
  expect(open).toContain('<screen name="home" on_open="start_scan">');
  const both = edited(open, 'on_close', 'stop_scan');
  expect(names(both)).toEqual(['open:start_scan', 'close:stop_scan']);
  expect(names(edited(both, 'on_open', 'look'))).toEqual(['open:look', 'close:stop_scan']);
  expect(edited(edited(both, 'on_open', ''), 'on_close', '')).toBe(SCREEN);
  expect(screenCallbackEdits(SCREEN, FILE, 'on_open', '')).toEqual([]);
});
