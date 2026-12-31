/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/edit-menu.spec.ts
 * Purpose: Select all and duplicate from the canvas and the element tree with
 *          each keyboard, and every command from the canvas toolbar's Edit menu
 *          (ui_spec §8), after which the canvas has the keyboard.
 * Description: The departures project with a second, small screen. A headless
 *              browser cannot answer a clipboard prompt, so where the engine
 *              would ask, the page's clipboard API is stood in for.
 */

import { expect, test, type Page } from '@playwright/test';
import { chooseFrom, menuName, openMenu } from './support/menu-bar';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, openFile, openShell, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const OTHER = 'screens/screen_other.xml';
const SCREEN = [
  '<screen name="other">',
  '  <view>',
  '    <u8g2gl_box name="near" x="10" y="10" width="20" height="20" />',
  '    <u8g2gl_box name="far" x="200" y="20" width="10" height="10" />',
  '  </view>',
  '</screen>',
  '',
].join('\n');

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the small screen, animation frozen, and waits until it is drawn. */
async function open(page: Page): Promise<void> {
  session = await startDesign({ files: { [OTHER]: SCREEN } });
  await openShell(page, session.url);
  await openFile(page, OTHER);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has('far'))).toBe(true);
  await page.getByRole('button', { name: /live/ }).click();
}

const text = (page: Page) => bufferText(page, OTHER);

for (const [keyboard, mod] of [
  ['Mac', 'Meta'],
  ['Windows', 'Control'],
] as const) {
  test(`select all and duplicate from the canvas and the tree, ${keyboard} keys @cross-browser`, async ({ page }) => {
    await open(page);
    await clickCanvas(page, 20, 20);
    await page.keyboard.press(`${mod}+a`);
    expect((await selectedNames(page)).names).toEqual(['near', 'far']);
    await page.keyboard.press(`${mod}+d`);
    expect((await selectedNames(page)).names).toEqual(['box_1', 'box_2']);
    expect(await text(page)).toContain('name="box_1" x="18" y="18"');
    await page.keyboard.press(`${mod}+z`);
    expect(await text(page)).toBe(SCREEN);

    await page.getByRole('treeitem', { name: /^near/ }).first().click();
    await page.keyboard.press(`${mod}+d`);
    expect(await text(page)).toContain('name="box_1" x="18" y="18"');
    await page.keyboard.press(`${mod}+a`);
    expect((await selectedNames(page)).names).toEqual(['near', 'box_1', 'far']);
  });
}

test('every command from the Edit menu, the canvas keeping the keyboard @cross-browser', async ({ page }) => {
  await page.addInitScript(() => {
    let held = '';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void (held = t), readText: async () => held } });
  });
  await open(page);
  await chooseFrom(page, 'Edit', 'Select all');
  expect((await selectedNames(page)).names).toEqual(['near', 'far']);
  await expect(page.locator('.canvas-frame')).toBeFocused();
  await chooseFrom(page, 'Edit', 'Delete');
  expect(await text(page)).not.toContain('<u8g2gl_box');
  await chooseFrom(page, 'Edit', 'Undo');
  expect(await text(page)).toBe(SCREEN);
  await chooseFrom(page, 'Edit', 'Redo');
  expect(await text(page)).not.toContain('<u8g2gl_box');
  await page.keyboard.press('Control+z');
  expect(await text(page)).toBe(SCREEN);
  await clickCanvas(page, 20, 20);
  await chooseFrom(page, 'Edit', 'Copy');
  await chooseFrom(page, 'Edit', 'Paste');
  await expect.poll(() => text(page)).toContain('name="box_1" x="18" y="18"');
  await chooseFrom(page, 'Edit', 'Cut');
  await expect.poll(() => text(page)).toBe(SCREEN);
  await clickCanvas(page, 20, 20);
  await chooseFrom(page, 'Edit', 'Duplicate');
  expect((await selectedNames(page)).names).toEqual(['box_1']);
  await page.keyboard.press('Escape');
  await openMenu(page, 'Edit');
  await expect(page.getByRole('menuitem', { name: 'Cut', exact: true })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(menuName(page, 'Edit')).toBeFocused();
});
