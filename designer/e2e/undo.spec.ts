/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/undo.spec.ts
 * Purpose: Undo and redo with the canvas or the element tree holding the
 *          keyboard, and from the toolbar (ui_spec §8), without a click into
 *          the XML: every kind of canvas edit goes back and comes again, and
 *          text fields keep their own ⌘Z.
 * Description: The departures project, frozen, driven by real mouse and key
 *              events in all three engines, with a Mac's keys and a Windows
 *              keyboard's.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, dragCanvas, dropTag, openFile, openShell, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const SCREEN = 'screens/screen_departures.xml';
/** Each keyboard's undo and redo. */
const KEYBOARDS = [
  { name: 'Mac', undo: 'Meta+z', redo: 'Meta+Shift+z' },
  { name: 'Windows', undo: 'Control+z', redo: 'Control+y' },
] as const;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the departures screen, animation frozen. */
async function open(page: Page): Promise<string> {
  session = await startDesign({});
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  return bufferText(page, SCREEN);
}

/** The property panel. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });

/** Waits until the canvas has drawn `name`, so a click on it can hit it. */
async function drawn(page: Page, name: string): Promise<void> {
  await expect.poll(() => page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has(name), name)).toBe(true);
}

for (const keys of KEYBOARDS) {
  test(`a move, nudge, resize, delete, align, property change and drop each undo and redo, ${keys.name} keys @cross-browser`, async ({ page }) => {
    const before = await open(page);
    const undoRedo = async (what: string): Promise<void> => {
      const after = await bufferText(page, SCREEN);
      expect(after, `${what} edited`).not.toBe(before);
      await page.keyboard.press(keys.undo);
      expect(await bufferText(page, SCREEN), `${what} undone`).toBe(before);
      await page.keyboard.press(keys.redo);
      expect(await bufferText(page, SCREEN), `${what} redone`).toBe(after);
      await page.keyboard.press(keys.undo);
      expect(await bufferText(page, SCREEN), `${what} undone again`).toBe(before);
      await drawn(page, 'sys_clock');
      await drawn(page, 'row0');
    };

    await dragCanvas(page, [100, 8], [106, 11]);
    await undoRedo('move');

    await clickCanvas(page, 100, 8);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await undoRedo('nudge');

    // row0 is 224 × 16 at (32, 0): its bottom handle is on the edge's middle.
    await clickCanvas(page, 100, 8);
    await dragCanvas(page, [143, 16], [143, 22]);
    await undoRedo('resize');

    await page.keyboard.press('Escape');
    await clickCanvas(page, 100, 8);
    await page.keyboard.press('Delete');
    expect((await selectedNames(page)).names).toEqual([]);
    await undoRedo('delete');
    expect((await selectedNames(page)).names).toEqual(['row0']);

    await clickCanvas(page, 200, 55, ['Shift']);
    await page.getByRole('button', { name: 'Align left edges' }).click();
    await page.locator('.canvas-frame').focus();
    await undoRedo('align');

    await page.keyboard.press('Escape');
    await clickCanvas(page, 200, 55);
    const x = panel(page).locator('[data-field="x"] input').first();
    await x.fill('3');
    await x.press('Enter');
    await page.locator('.canvas-frame').focus();
    await undoRedo('property change');

    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await dropTag(page, 'u8g2gl_box', 10, 40);
    await undoRedo('drop');
  });
}

test('the toolbar’s Undo and Redo are enabled exactly when there is something to step to, and leave the canvas its keys @cross-browser', async ({ page }) => {
  const before = await open(page);
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await clickCanvas(page, 100, 8);
  await page.keyboard.press('ArrowDown');
  const after = await bufferText(page, SCREEN);
  await expect(undo).toBeEnabled();
  await undo.click();
  expect(await bufferText(page, SCREEN)).toBe(before);
  await expect(undo).toBeDisabled();
  await redo.click();
  expect(await bufferText(page, SCREEN)).toBe(after);
  await expect(redo).toBeDisabled();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, SCREEN)).toBe(before);
});

test('the element tree answers the same keys, and keeps the keyboard when its row goes @cross-browser', async ({ page }) => {
  const before = await open(page);
  await clickCanvas(page, 100, 8);
  await page.keyboard.press('Delete');
  const after = await bufferText(page, SCREEN);
  const row = (name: string) => page.locator(`.element-tree[data-file="${SCREEN}"] [role="treeitem"][data-name="${name}"]`);
  await expect(row('row0')).toHaveCount(0);
  await row('sys_clock').locator('.element-row').first().click();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, SCREEN)).toBe(before);
  // The row that has the keyboard is the one a redo takes away.
  await row('row0').locator('.element-row').first().click();
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await bufferText(page, SCREEN)).toBe(after);
  await expect(row('row0')).toHaveCount(0);
  await expect(page.locator('.element-tree :focus')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, SCREEN)).toBe(before);
});

test('a property field keeps its own undo, and the keys do nothing during a drag', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 100, 8);
  await page.keyboard.press('ArrowDown');
  const after = await bufferText(page, SCREEN);
  await panel(page).locator('[data-field="x"] input').first().focus();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, SCREEN)).toBe(after);

  const frame = page.locator('.canvas-frame canvas.frame');
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.13);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.13, { steps: 4 });
  const dragged = await bufferText(page, SCREEN);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bufferText(page, SCREEN)).toBe(dragged);
  await page.mouse.up();
});
