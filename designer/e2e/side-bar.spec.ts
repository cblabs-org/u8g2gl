/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/side-bar.spec.ts
 * Purpose: The side bar and the toolchain's status in the local designer
 *          (ui_spec §6): Save all from its menu, a closed panel that opens for
 *          "Browse fonts…" and closes again after, and a project with no C++
 *          widget told nothing of a missing toolchain until it has one.
 * Description: Against the real `u8g2gl design`, with no toolchain. The menus'
 *              keyboard and the panel's memory are side-bar.static.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { openFile, openShell } from './support/shell';
import { chooseFrom, openMenu } from './support/menu-bar';
import { viewButton } from './support/side-bar';

/** The first tutorial's project: one screen, one label, no widget. */
const NO_CPP = join(REPO, 'examples', '01_FirstScreen', 'src', 'u8g2gl');
const SCREEN = 'screens/screen_main.xml';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

test('the local designer has no project bar, and its File menu saves all', async ({ page }) => {
  session = await startDesign({ fixture: NO_CPP });
  await openShell(page, session.url);
  await expect(page.locator('.demo-bar')).toHaveCount(0);
  const entries = (await openMenu(page, 'File')).getByRole('menuitem');
  await expect(entries).toHaveText(['Save all', 'Generate', 'Save as PNG›']);
  await expect(entries.first()).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');

  await openFile(page, SCREEN);
  await page.locator('.monaco-editor .view-line').first().click();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await expect(page.locator('.unsaved-save')).toBeVisible();
  await chooseFrom(page, 'File', 'Save all');
  await expect(page.locator('.unsaved-save')).toHaveCount(0);
  await expect(page.getByRole('dialog'), 'only the demo has a box').toHaveCount(0);
});

test('a closed panel opens for "Browse fonts…", and is closed again once a font is chosen or the search given up', async ({ page }) => {
  session = await startDesign({ fixture: NO_CPP });
  await openShell(page, session.url);
  await page.locator('.sidebar').getByRole('treeitem', { name: 'label_1', exact: true }).click();
  await viewButton(page, 'Project').click();
  await expect(page.locator('.sidebar')).toHaveCount(0);

  await page.locator('.property-panel').getByRole('button', { name: 'Browse fonts…' }).first().click();
  await expect(page.getByRole('complementary', { name: 'Fonts', exact: true })).toBeVisible();
  await expect(viewButton(page, 'Fonts')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.fonts-request').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.sidebar')).toHaveCount(0);
});

test('without a toolchain a project with no C++ widget is not warned; a C++ widget brings the warning and the offer', async ({ page }) => {
  session = await startDesign({ fixture: NO_CPP, fakeInstall: { linkRunnerToolchain: false } });
  await openShell(page, session.url);
  const status = page.locator('.status-item.wasm');
  await expect(status).toHaveAttribute('data-wasm', 'none', { timeout: 30_000 });
  await expect(status).toHaveText('● editor Wasm: built-in renderer, all this project needs');
  await expect(page.locator('.install-toolchain')).toHaveCount(0);
  await expect(page.locator('.run-button')).toHaveAttribute('data-reason', /^no toolchain: .*'u8g2gl toolchain install'/);
  await expect(page.locator('.run-button')).not.toHaveAttribute('data-reason', /Install toolchain…/);

  // --- A widget of the author's own, drawn by C++ ---
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  await form.getByRole('radio', { name: 'C++', exact: true }).check();
  await form.getByLabel('Widget name').fill('wd_dial');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(status).toContainText('no toolchain', { timeout: 30_000 });
  await expect(page.locator('.install-toolchain-status')).toHaveText('Install toolchain…');
  await expect(page.locator('.run-button')).toHaveAttribute('data-reason', /Install toolchain…/);
});
