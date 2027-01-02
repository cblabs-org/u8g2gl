/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/demo-bar.ts
 * Purpose: The demo bar's Download menu, as an author uses it.
 *
 * Exports:
 * - SKETCH, ZIP, FOLDER, PROJECT: The ways out, as the menu and the box name them
 * - downloadFrom():  One chosen from the bar's Download menu
 */

import type { Page } from '@playwright/test';

export const SKETCH = 'Arduino sketch';
export const ZIP = 'Project and C++ (.zip)';
export const PROJECT = 'Project only (.zip)';
export const FOLDER = 'Work in my own folder…';

/** @brief Opens the bar's Download menu and chooses a way out. */
export async function downloadFrom(page: Page, way: string = ZIP): Promise<void> {
  await page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download' }).click();
  await page.getByRole('menu', { name: 'Download' }).getByRole('menuitem', { name: way, exact: true }).click();
}
