/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/side-bar.ts
 * Purpose: The side bar as an author works it, said once: its views' buttons,
 *          and an entry of its Menu, so a test that only needs a sample or a
 *          zip open does not spell out how.
 * Description: Clicks, over a Playwright `Page`.
 *
 * Exports:
 * - viewButton():       A view's button, by its name
 * - openProjectMenu():  Open the Menu
 * - generateButton():   Generate, above the views
 * - chooseFromMenu():   Choose one of its entries, through a submenu if given two names
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** @brief A view's button. */
export function viewButton(page: Page, name: 'Project' | 'Add' | 'Data' | 'Fonts'): Locator {
  return page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name, exact: true });
}

/** @brief The bar's Generate button. */
export function generateButton(page: Page): Locator {
  return page.locator('.activity-bar').getByRole('button', { name: 'Generate', exact: true });
}

/** @brief Opens the project menu and returns it. */
export async function openProjectMenu(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Project menu' });
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * @brief Opens the project menu and chooses an entry.
 * @param path The entry's label, after its parent's when it is in a submenu.
 */
export async function chooseFromMenu(page: Page, ...path: readonly string[]): Promise<void> {
  await openProjectMenu(page);
  // An entry that opens a submenu has an arrow after its label.
  for (const label of path) await page.getByRole('menuitem', { name: new RegExp(`^${label}›?$`) }).click();
}
