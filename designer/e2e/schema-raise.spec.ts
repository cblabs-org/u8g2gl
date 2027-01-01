/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/schema-raise.spec.ts
 * Purpose: Choosing a colour for a shape in a schema 1.0 project makes it a 1.1
 *          one, and one undo takes back both, in whichever file it is asked
 *          for (design_spec §15.4).
 * Description: The departures project over the real Monaco, whose grouped undo
 *              `UndoGroup` relies on without a public type.
 */

import { expect, test } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { clickCanvas, dropTag, openFile, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const SCREEN = 'screens/screen_departures.xml';
const PROJECT = 'u8g2gl.xml';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

test('a colour chosen in the panel raises the schema number, and one undo takes back both @cross-browser', async ({ page }) => {
  session = await startDesign({});
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_box', 10, 40);
  // The project's file is not open in any tab, so its text is asked of the documents.
  const texts = () =>
    page.evaluate((paths) => paths.map((path) => (window as unknown as TestHandle).__u8g2gl.documents.textOf(path) ?? ''), [SCREEN, PROJECT]);
  const before = await texts();
  expect(before[1]).toContain('schema="1.0"');

  await page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="draw_color"]').getByRole('button', { name: 'xor' }).click();
  const after = await texts();
  expect(after[0]).toContain('draw_color="xor"');
  expect(after[1]).toBe(before[1]!.replace('schema="1.0"', 'schema="1.1"'));

  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await undo.click();
  expect(await texts()).toEqual(before);
  await redo.click();
  expect(await texts()).toEqual(after);
  // Asked for in the other file, it takes back both too.
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), PROJECT);
  expect(await texts()).toEqual(before);

  // Any other property leaves the project alone.
  await clickCanvas(page, 12, 42);
  await page.keyboard.press('ArrowRight');
  const moved = await texts();
  expect(moved[0]).not.toBe(before[0]);
  expect(moved[1]).toBe(before[1]);
});
