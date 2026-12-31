/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/side-bar.ts
 * Purpose: The side bar as an author works it, said once: its views' buttons
 *          and Generate.
 * Description: Clicks, over a Playwright `Page`.
 *
 * Exports:
 * - viewButton():       A view's button, by its name
 * - generateButton():   Generate, above the views
 */

import type { Locator, Page } from '@playwright/test';

/** @brief A view's button. */
export function viewButton(page: Page, name: 'Project' | 'Add' | 'Data' | 'Fonts'): Locator {
  return page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name, exact: true });
}

/** @brief The bar's Generate button. */
export function generateButton(page: Page): Locator {
  return page.locator('.activity-bar').getByRole('button', { name: 'Generate', exact: true });
}
