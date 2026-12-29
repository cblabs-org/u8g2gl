/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/activity-views.test.ts
 * Purpose: The side bar draws a real icon for every view: each view's
 *          Lucide name resolves, so none falls back to the generic `puzzle`.
 * Description: Checks `ACTIVITY_VIEWS` against `resolveIcon`, the lookup
 *              `<Icon>` itself uses.
 */

import { expect, test } from '@playwright/test';
import { FALLBACK_ICON, resolveIcon } from '../../src/icons/icon-names';
import { ACTIVITY_VIEWS } from '../../src/ui/activity-views';

test('every icon of the side bar resolves, and none is the fallback', () => {
  for (const icon of [...ACTIVITY_VIEWS.map((view) => view.icon), 'menu', 'file-code', 'loader-circle', 'message-square', 'circle-question-mark']) {
    const symbol = resolveIcon(icon);
    expect(symbol, icon).toBeDefined();
    expect(symbol, icon).not.toBe(FALLBACK_ICON);
  }
});

test('the views are Project, Add, Data and Fonts, in that order', () => {
  expect(ACTIVITY_VIEWS.map((view) => view.id)).toEqual(['explorer', 'palette', 'samples', 'fonts']);
  expect(ACTIVITY_VIEWS.map((view) => view.label)).toEqual(['Project', 'Add', 'Data', 'Fonts']);
});
