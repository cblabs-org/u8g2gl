/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/menu-bar.ts
 * Purpose: The menu bar as an author works it, said once, so a test that only
 *          needs a sample or a command does not spell out how.
 * Description: Clicks, over a Playwright `Page`.
 *
 * Exports:
 * - MenuName:      The menus
 * - menuName():    A menu's name on the bar
 * - openMenu():    Open a menu
 * - chooseFrom():  Choose an entry, through a submenu if given two names
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** The menus, left to right. */
export type MenuName = 'File' | 'Edit' | 'View' | 'Arrange' | 'Help';

/** @brief A menu's name on the bar. */
export function menuName(page: Page, name: MenuName): Locator {
  return page.getByRole('menubar').getByRole('menuitem', { name, exact: true });
}

/** @brief Opens a menu and returns it. */
export async function openMenu(page: Page, name: MenuName): Promise<Locator> {
  await menuName(page, name).click();
  const menu = page.getByRole('menu', { name, exact: true });
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * @brief Opens a menu and chooses an entry.
 * @param path The entry's label, or a submenu's and then an entry's in it.
 */
export async function chooseFrom(page: Page, name: MenuName, ...path: readonly string[]): Promise<void> {
  await openMenu(page, name);
  // An entry that opens a submenu has an arrow after its label.
  for (const label of path) await page.locator('.context-menu').getByRole('menuitem', { name: new RegExp(`^${label.replace(/[()]/g, '\\$&')}›?$`) }).click();
}
