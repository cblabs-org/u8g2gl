/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/editor-area.ts
 * Purpose: The editor area's panels as an author meets them: where each group
 *          of tabs is, and dragging a tab or a divider with the mouse. Shared
 *          by the served and the static tests of the remembered layout.
 * Description: Helpers over a Playwright `Page`, on what Dockview draws.
 *
 * Exports:
 * - GroupBox:       A group's tabs and its place on the page
 * - groups():       Every group on screen, left to right, then top to bottom
 * - groupOf():      The one that holds a tab
 * - dragTab():      Drag a tab to a side of another tab's group
 * - dragDivider():  Drag the divider under a group's bottom edge
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** A group of tabs: their names, without the unsaved mark, and where it is on the page. */
export interface GroupBox {
  readonly tabs: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** @brief Every group on screen, left to right, then top to bottom. */
export async function groups(page: Page): Promise<GroupBox[]> {
  const found = await page.locator('.dv-groupview').evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { tabs: Array.from(element.querySelectorAll('.dv-tab'), (tab) => (tab.textContent ?? '').replace('● ', '')), x, y, width, height };
    }),
  );
  return found.sort((a, b) => a.x - b.x || a.y - b.y);
}

/** @brief The group that holds a tab. */
export async function groupOf(page: Page, tab: string): Promise<GroupBox> {
  const group = (await groups(page)).find(({ tabs }) => tabs.includes(tab));
  if (group === undefined) throw new Error(`no tab '${tab}'`);
  return group;
}

// groupWith
// The group that holds a tab, to act on.
const groupWith = (page: Page, tab: string): Locator => page.locator('.dv-groupview').filter({ has: page.locator('.dv-tab', { hasText: tab }) });

/** @brief Drags a tab to one side of the group that holds another, and waits until it is there. */
export async function dragTab(page: Page, tab: string, side: 'left' | 'right' | 'top' | 'bottom', of: string): Promise<void> {
  const target = groupWith(page, of).locator('.dv-content-container');
  const box = await target.boundingBox();
  if (box === null) throw new Error(`no group with '${of}'`);
  const near = { left: [0.06, 0.5], right: [0.94, 0.5], top: [0.5, 0.06], bottom: [0.5, 0.94] }[side] as [number, number];
  await page.locator('.dv-tab', { hasText: tab }).dragTo(target, { targetPosition: { x: box.width * near[0], y: box.height * near[1] } });
  const beside = async (): Promise<boolean> => {
    const [moved, there] = [await groupOf(page, tab), await groupOf(page, of)];
    if (side === 'left' || side === 'right') return moved.y === there.y && (side === 'left' ? moved.x < there.x : moved.x > there.x);
    return moved.x === there.x && (side === 'top' ? moved.y < there.y : moved.y > there.y);
  };
  await expect.poll(beside, { message: `${tab} at the ${side} of ${of}` }).toBe(true);
  // Playwright's WebKit sends no pointerdown for the first press after a drag; this is that press.
  await page.locator('.dv-tab', { hasText: tab }).click();
}

/** @brief Drags the divider along a group's bottom edge, down by `by` pixels. */
export async function dragDivider(page: Page, below: string, by: number): Promise<void> {
  const { x, y, width, height } = await groupOf(page, below);
  await page.mouse.move(x + width / 2, y + height);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height + by / 2);
  await page.mouse.move(x + width / 2, y + height + by);
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await groupOf(page, below)).height - height - by)).toBeLessThanOrEqual(1);
}
