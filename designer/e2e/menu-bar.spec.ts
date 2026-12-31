/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/menu-bar.spec.ts
 * Purpose: The menu bar and the canvas's right-click menu behave as a
 *          desktop's do (ui_spec §6, §8): switching along the bar with the
 *          mouse and the keyboard, F10, the keyboard going back where it was;
 *          Edit on the XML when that had the keyboard last; and a right-click
 *          that selects what is under it.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { chooseFrom, menuName, openMenu } from './support/menu-bar';
import { bufferText, clickCanvas, devicePoint, openFile, openShell, selectedNames } from './support/shell';

const FILE = 'screens/screen_menus.xml';
const SCREEN = `<screen name="menus">
  <view>
    <u8g2gl_obj name="holder" x="10" y="10" width="40" height="40">
      <u8g2gl_box name="inner" x="4" y="4" width="16" height="16" />
    </u8g2gl_obj>
    <u8g2gl_box name="far" x="100" y="20" width="20" height="20" />
  </view>
</screen>
`;

let session: DesignSession | undefined;

test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the screen, its animation frozen, with a clipboard of the test's own. */
async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let held = '';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void (held = t), readText: async () => held } });
  });
  session = await startDesign({ files: { [FILE]: SCREEN } });
  await openShell(page, session.url);
  await openFile(page, FILE);
  await expect(page.locator('.screen-name')).toHaveText('menus');
}

/** Right-clicks device pixel (x, y) and returns the menu. */
async function rightClick(page: Page, x: number, y: number) {
  const at = await devicePoint(page, x, y);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  return page.getByRole('menu', { name: 'Canvas' });
}

const text = (page: Page) => bufferText(page, FILE);
const shownMenu = (page: Page) => page.locator('.context-menu').first();

test('with one menu open the mouse and the arrows switch along the bar, and Escape leaves it on its name @cross-browser', async ({ page }) => {
  await open(page);
  await openMenu(page, 'File');
  await menuName(page, 'View').hover();
  await expect(shownMenu(page)).toHaveAttribute('aria-label', 'View');
  await page.keyboard.press('ArrowRight');
  await expect(shownMenu(page)).toHaveAttribute('aria-label', 'Arrange');
  await expect(menuName(page, 'Arrange')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(shownMenu(page)).toHaveAttribute('aria-label', 'Edit');
  await page.keyboard.press('Escape');
  await expect(page.locator('.context-menu')).toHaveCount(0);
  await expect(menuName(page, 'Edit')).toBeFocused();
  // With none open, the arrows go along the names, round the end.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(menuName(page, 'Help')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Quickstart' })).toBeFocused();
  // A second press on a name, or one elsewhere, closes its menu.
  await menuName(page, 'Help').click();
  await expect(page.locator('.context-menu')).toHaveCount(0);
});

test('F10 goes to the bar and back to the canvas @cross-browser', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 105, 25);
  await page.keyboard.press('F10');
  await expect(menuName(page, 'File')).toBeFocused();
  await page.keyboard.press('F10');
  await expect(page.locator('.canvas-frame')).toBeFocused();
  await page.keyboard.press('F10');
  await page.keyboard.press('Escape');
  await expect(page.locator('.canvas-frame')).toBeFocused();
  expect((await selectedNames(page)).names).toEqual(['far']);
});

test('Edit acts on the XML while that had the keyboard last, says so, and on the canvas again after a click there @cross-browser', async ({ page }) => {
  await open(page);
  const xml = page.locator(`.editor-host[data-editor-path="${FILE}"]`);
  await xml.locator('.view-line').nth(1).click();
  await page.keyboard.press('End');
  await page.keyboard.type('abc');
  await expect.poll(() => text(page)).toContain('<view>abc');
  await expect(await openMenu(page, 'Edit')).toHaveAccessibleDescription('Acts on the XML of screen_menus.xml');
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('menuitem', { name: 'Copy' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('menuitem', { name: 'Undo' }).click();
  await expect.poll(() => text(page)).not.toContain('abc');
  // The keyboard is in the XML again, where it was.
  await page.keyboard.type(' ');
  await expect.poll(() => text(page)).toContain('<view> ');
  await chooseFrom(page, 'Edit', 'Undo');
  await expect.poll(() => text(page)).toBe(SCREEN);

  await chooseFrom(page, 'Edit', 'Select all');
  await chooseFrom(page, 'Edit', 'Cut');
  await expect.poll(() => text(page)).toBe('');
  await chooseFrom(page, 'Edit', 'Paste');
  await expect.poll(() => text(page)).toBe(SCREEN);

  await clickCanvas(page, 105, 25);
  await chooseFrom(page, 'Edit', 'Delete');
  await expect.poll(() => text(page)).not.toContain('name="far"');
});

test('a file command chosen while typing gives the keyboard back to the XML @cross-browser', async ({ page }) => {
  await open(page);
  await page.locator(`.editor-host[data-editor-path="${FILE}"] .view-line`).nth(1).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await chooseFrom(page, 'File', 'Save all');
  await expect(page.locator('.unsaved-save')).toHaveCount(0);
  await page.keyboard.type('x');
  await expect.poll(() => text(page)).toContain('<view> x');
});

test('a right-click selects what is under it, container first, and keeps a selection it is on @cross-browser', async ({ page }) => {
  await open(page);
  const menu = await rightClick(page, 105, 25);
  await expect(menu).toBeVisible();
  expect((await selectedNames(page)).names).toEqual(['far']);
  await menu.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect.poll(() => text(page)).toContain('name="box_1"');
  await expect(page.locator('.canvas-frame')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect.poll(() => text(page)).toBe(SCREEN);

  await rightClick(page, 20, 20);
  expect((await selectedNames(page)).names).toEqual(['holder']);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // On one of several, all stay selected; nothing has moved.
  await page.keyboard.press('Control+a');
  await rightClick(page, 105, 25);
  expect((await selectedNames(page)).names).toEqual(['holder', 'far']);
  await menu.getByRole('menuitem', { name: /^Align/ }).click();
  await page.getByRole('menuitem', { name: 'Align top edges' }).click();
  await expect.poll(() => text(page)).toContain('name="far" x="100" y="10"');
});

test('on empty canvas the menu offers Paste and Select all, and from the keyboard it is the selection’s @cross-browser', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 105, 25);
  const menu = await rightClick(page, 200, 60);
  await expect(menu.getByRole('menuitem')).toHaveCount(2);
  expect((await selectedNames(page)).names).toEqual([]);
  await menu.getByRole('menuitem', { name: 'Select all' }).click();
  expect((await selectedNames(page)).names).toEqual(['holder', 'far']);

  for (const key of ['Shift+F10', 'ContextMenu']) {
    await page.keyboard.press(key);
    await expect(menu.getByRole('menuitem', { name: 'Group', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.canvas-frame')).toBeFocused();
  }

  // The dark area round the display is empty canvas too.
  const stage = (await page.locator('.canvas-stage').boundingBox())!;
  await page.mouse.click(stage.x + 12, stage.y + stage.height - 12, { button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveCount(2);
  expect(await text(page)).toBe(SCREEN);
});

test('View opens and closes the side panels and shows what the eye hid; Arrange unlocks all', async ({ page }) => {
  await open(page);
  await openMenu(page, 'View');
  await page.getByRole('menuitemcheckbox', { name: 'Fonts panel' }).click();
  await expect(page.getByRole('complementary', { name: 'Fonts', exact: true })).toBeVisible();
  await openMenu(page, 'View');
  await expect(page.getByRole('menuitemcheckbox', { name: 'Fonts panel' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menuitem', { name: 'Show all hidden elements' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');

  await clickCanvas(page, 105, 25);
  await chooseFrom(page, 'Arrange', 'Lock');
  await expect(page.locator('.design-locked-badge')).toBeVisible();
  await chooseFrom(page, 'Arrange', 'Unlock all');
  await expect(page.locator('.design-locked-badge')).toHaveCount(0);
});
