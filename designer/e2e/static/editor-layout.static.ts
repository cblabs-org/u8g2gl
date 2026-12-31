/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/editor-layout.static.ts
 * Purpose: The editor area's layout in the hosted designer, in every engine
 *          (ui_spec §6): found again after a reload, whichever project is
 *          open; usable in a window far smaller than the one it was made in;
 *          put back by Reset layout; and, when what is stored is damaged,
 *          foreign or refused, the first visit's layout with no complaint.
 * Description: Against the static build, on the bundled samples. A restart of
 *              the local server is editor-layout.spec.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test, type Page } from '@playwright/test';
import { dragDivider, dragTab, groups } from '../support/editor-area';
import { openFile } from '../support/shell';
import { chooseFrom } from '../support/menu-bar';

const KEY = 'u8g2gl.editor-layout';
const SCREEN = 'screens/screen_main.xml';
const [CANVAS, XML, PROBLEMS, OUTPUT] = ['Canvas', 'screen_main.xml', 'Problems', 'Output'];
/** The first visit's groups, with a file open: left to right, then top to bottom. */
const FIRST_VISIT = [[CANVAS], [PROBLEMS, OUTPUT], [XML]];
const STACKED = [[CANVAS], [XML], [PROBLEMS, OUTPUT]];

// openDemo
// Loads the demo on a sample and waits for its first live frame.
async function openDemo(page: Page, sample = 'smoke'): Promise<void> {
  await page.goto(`./?sample=${sample}`);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// tabNames
// The tabs of each group on screen.
const tabNames = async (page: Page): Promise<ReadonlyArray<readonly string[]>> => (await groups(page)).map(({ tabs }) => tabs);

test('an arrangement is found again after a reload, in another project too, and Reset layout puts it back with the file open and its edit unsaved @cross-browser', async ({ page }) => {
  await openDemo(page);
  await openFile(page, SCREEN);
  const first = await groups(page);
  expect(first.map(({ tabs }) => tabs)).toEqual(FIRST_VISIT);
  await dragTab(page, XML, 'bottom', CANVAS);
  await dragDivider(page, CANVAS, 80);
  const arranged = await groups(page);

  await openDemo(page);
  await openFile(page, SCREEN);
  const found = await groups(page);
  expect(found.map(({ tabs }) => tabs)).toEqual(STACKED);
  for (const [index, box] of found.entries()) expect(Math.abs(box.height - (arranged[index]?.height ?? 0))).toBeLessThanOrEqual(2);

  await openDemo(page, 'departures');
  await openFile(page, 'screens/screen_main.xml');
  expect(await tabNames(page)).toEqual([[CANVAS], ['screen_main.xml'], [PROBLEMS, OUTPUT]]);

  await openDemo(page);
  await openFile(page, SCREEN);
  const host = page.locator(`.editor-host[data-editor-path="${SCREEN}"]`);
  await host.locator('.view-line').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type('<!--mine-->');
  await expect(host).toHaveAttribute('data-dirty', 'true');
  await chooseFrom(page, 'View', 'Reset layout');
  await expect.poll(() => groups(page)).toEqual(first);
  await expect(host.locator('.view-lines')).toContainText('<!--mine-->');
  await expect(host).toHaveAttribute('data-dirty', 'true');
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
});

test('a layout from a large window has every panel in reach in a small one, and is not changed by it @cross-browser', async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1500 });
  await openDemo(page);
  await openFile(page, SCREEN);
  await dragTab(page, XML, 'bottom', CANVAS);
  // Problems and the XML at their least, which is a sliver of a window this tall.
  const { height } = (await groups(page))[0] ?? { height: 0 };
  const { height: room } = (await page.locator('main.editor-area').boundingBox()) ?? { height: 0 };
  await dragDivider(page, CANVAS, room - height - 210);
  const large = await groups(page);
  const kept = await page.evaluate((key) => localStorage.getItem(key), KEY);

  await page.setViewportSize({ width: 1024, height: 600 });
  await openDemo(page);
  await openFile(page, SCREEN);
  expect(await tabNames(page)).toEqual(STACKED);
  const area = await page.locator('main.editor-area').boundingBox();
  for (const { tabs, x, y, width, height: tall } of await groups(page)) {
    expect(Math.min(width, tall), `${tabs[0]} has room`).toBeGreaterThanOrEqual(99);
    expect(x + width, `${tabs[0]} is inside`).toBeLessThanOrEqual((area?.x ?? 0) + (area?.width ?? 0) + 1);
    expect(y + tall, `${tabs[0]} is inside`).toBeLessThanOrEqual((area?.y ?? 0) + (area?.height ?? 0) + 1);
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(kept);

  await page.setViewportSize({ width: 2400, height: 1500 });
  await openDemo(page);
  await openFile(page, SCREEN);
  for (const [index, box] of (await groups(page)).entries()) expect(Math.abs(box.height - (large[index]?.height ?? 0))).toBeLessThanOrEqual(2);
});

test('something damaged, foreign, or without a canvas is the first visit’s layout, with no error @cross-browser', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await openDemo(page);
  await openFile(page, SCREEN);
  const first = await groups(page);
  const tabs = (...names: string[]): unknown => ({ tabs: names });
  const column = (...nodes: unknown[]): unknown => ({ split: 'column', parts: nodes.map((node) => ({ share: 1 / nodes.length, node })) });
  for (const value of [
    '{"version":1,"layout":',
    '"stacked"',
    JSON.stringify({ version: 99, layout: column(tabs('canvas', 'files'), tabs('problems', 'output')) }),
    JSON.stringify({ version: 1, layout: column(tabs('files'), tabs('problems', 'output')) }),
    JSON.stringify({ version: 1, layout: column(tabs('canvas', 'files'), tabs('output')) }),
    JSON.stringify({ version: 1, layout: column(tabs('canvas', 'files', 'flow'), tabs('problems', 'output')) }),
    JSON.stringify({ grid: { root: { type: 'branch', data: [] }, width: 1, height: 1, orientation: 'HORIZONTAL' }, panels: {} }),
  ]) {
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [KEY, value] as const);
    await openDemo(page);
    await openFile(page, SCREEN);
    expect(await groups(page), value).toEqual(first);
  }
  expect(errors).toEqual([]);
});

test('a browser that refuses storage still arranges and resets, and remembers nothing @cross-browser', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('refused', 'SecurityError');
      },
    });
  });
  await openDemo(page);
  await openFile(page, SCREEN);
  await dragTab(page, XML, 'bottom', CANVAS);
  expect(await tabNames(page)).toEqual(STACKED);
  await chooseFrom(page, 'View', 'Reset layout');
  await expect.poll(() => tabNames(page)).toEqual(FIRST_VISIT);
});
