/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/walkthrough-fixes.spec.ts
 * Purpose: What a newcomer's walk through the tutorials tripped on (U-2), one
 *          test per item, so none of it comes back: a suggested name typing
 *          appended to, a click beside the display that did nothing, a
 *          dropdown nothing named, a button below the fold, names cut to
 *          "but…", an align that ignored the style, compile errors that
 *          showed the author's home folder, and a panel left scrolled
 *          sideways.
 * Description: Every test runs at the suite's 1400×820 with the default panes,
 *              which is where the walk saw them, on the projects the tutorials
 *              build (`test/scenarios/`). The compile errors need the
 *              toolchain (u8g2gl toolchain status) and skip without it.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { REPO, startDesign, toolchainAvailable, type DesignSession, type StartOptions } from './support/design-session';
import { bufferText, clickCanvas, devicePoint, openShell, selectedNames } from './support/shell';

/** Tutorial 3's finished project: styles, buttons in a ring, three subjects, two sample sets. */
const SETTINGS = join(REPO, 'test', 'scenarios', 'settings', 'project');
/** Tutorial 4's: a layout + C++ widget placed with two `<column>` children. */
const HYBRID = join(REPO, 'test', 'scenarios', 'hybrid', 'project');
const MAIN = 'screens/screen_main.xml';
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const WIDGET_HEADER = 'widgets/wd_zone_list/wd_zone_list.hpp';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The property panel. */
const panel = (page: Page): Locator => page.getByRole('complementary', { name: 'Properties' });

/** Opens the designer on a project, its `main` screen shown. */
async function openMain(page: Page, options: StartOptions = { fixture: SETTINGS }): Promise<void> {
  session = await startDesign(options);
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${MAIN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
}

/** Selects an element of `main` by its row in the Explorer. */
async function selectRow(page: Page, name: string): Promise<void> {
  await page.locator(`[role="treeitem"][data-name="${name}"] > .element-row`).click();
  await expect(panel(page).locator('.panel-subtitle')).toHaveText(name);
}

/** Opens globals.xml's form. */
async function openGlobals(page: Page): Promise<Locator> {
  await page.click('.sidebar .file[data-path="globals.xml"]');
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await expect(form).toBeVisible();
  return form;
}

/** The text a field has selected. */
async function selectedText(input: Locator): Promise<string> {
  return input.evaluate((element: HTMLInputElement) => element.value.slice(element.selectionStart ?? 0, element.selectionEnd ?? 0));
}

/** How far a box's content is wider than the box, in pixels. */
async function sidewaysOverflow(box: Locator): Promise<number> {
  return box.evaluate((element) => element.scrollWidth - element.clientWidth);
}

/** Whether an element lies wholly inside the visible part of another. */
async function isInside(inner: Locator, outer: Locator): Promise<boolean> {
  const [a, b] = [await inner.boundingBox(), await outer.boundingBox()];
  if (a === null || b === null) return false;
  return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
}

// --- 3: suggested names ---

test('a form that opens on a suggested name has it selected, so typing replaces it', async ({ page }) => {
  await openMain(page);
  // Declare a subject…, from a binding.
  await selectRow(page, 'label_1');
  await panel(page).getByRole('combobox', { name: 'bind_text', exact: true }).selectOption({ label: 'Declare a subject…' });
  const subject = panel(page).getByLabel('Subject name');
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue('label_1_text');
  await page.keyboard.type('greeting');
  await expect(subject).toHaveValue('greeting');

  // Rename…, from globals.xml.
  const form = await openGlobals(page);
  await form.locator('tr[data-subject="brightness"]').getByRole('button', { name: 'Rename Int subject brightness' }).click();
  const renamed = page.getByRole('dialog', { name: 'Rename subject brightness' }).getByRole('textbox', { name: 'New name' });
  await expect(renamed).toHaveValue('brightness');
  await page.keyboard.type('level');
  await expect(renamed).toHaveValue('level');
});

test('@cross-browser a name field is selected when it is clicked into; a second click places the caret', async ({ page }) => {
  await openMain(page);
  const form = await openGlobals(page);
  const name = form.locator('.form-item[data-element="const-int"]').getByRole('textbox', { name: 'name', exact: true });
  await expect(name).toHaveValue('margin');
  await name.click();
  await expect.poll(() => selectedText(name)).toBe('margin');
  await name.click({ position: { x: 14, y: 8 } });
  await expect.poll(() => selectedText(name)).toBe('');
  await page.keyboard.type('X');
  await expect(name).toHaveValue(/^m.*X.*n$/);
  await page.keyboard.press('Escape');

  // Tab into it selects it too.
  await form.locator('.form-item[data-element="const-int"]').getByRole('button', { name: 'About name' }).focus();
  await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await expect.poll(() => selectedText(name)).toBe('margin');

  // A callback's name.
  await page.click(`.sidebar .file[data-path="${MAIN}"]`);
  await selectRow(page, 'button_2');
  const callback = panel(page).getByRole('textbox', { name: 'Event 1 callback' });
  await callback.click();
  await expect.poll(() => selectedText(callback)).toBe('on_units_pressed');
});
