/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/new-widget.spec.ts
 * Purpose: New widget… (ui_spec §7.2) end to end, from the panels
 *          alone: create a widget from the Explorer, lay it out on its free
 *          frame, which starts at the cap, then place it on a screen from the
 *          Palette, sized from its content's reach.
 * Description: The departures project. The test starts its own server on a
 *              fresh copy.
 */

import { expect, test } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const PATH = 'widgets/wd_clockface/wd_clockface.xml';
const SCREEN = 'screens/screen_departures.xml';

let session: DesignSession;

test.beforeEach(async () => {
  session = await startDesign();
});

test.afterEach(async () => {
  await session.stop();
});

test('New widget… writes the manifest, opens it on its free frame, and the Palette places it on a screen at once', async ({ page }) => {
  await openShell(page, session.url);
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  // A name an element already has is refused before anything is written.
  await form.getByLabel('Widget name').fill('wd_service_list');
  await expect(form.getByRole('alert')).toContainText('already an element');
  await expect(form.getByRole('button', { name: 'Create' })).toBeDisabled();

  await form.getByLabel('Widget name').fill('wd_clockface');
  await form.getByRole('button', { name: 'Create' }).click();

  // Written at once, and open in widget context on the free frame at the cap.
  await expect.poll(() => { try { return session.read(PATH); } catch { return ''; } }).toContain('<widget name="wd_clockface">');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_clockface');
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display)).toEqual({ width: 256, height: 64 });

  // Laid out from the Palette, into its <view>: a 16×8 box at 2,2, not at
  // the corner, so it reaches 18×10.
  await page.getByRole('button', { name: 'Palette' }).click();
  await dropTag(page, 'u8g2gl_box', 2, 2);
  await expect.poll(async () => bufferText(page, PATH)).toMatch(/<view>\s*<u8g2gl_box name="box_\d+" x="2" y="2" width="16" height="8"/);

  // Placed on a screen from the Palette straight away.
  await page.getByRole('button', { name: 'Explorer' }).click();
  await page.click(`.sidebar .file[data-path="${SCREEN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).not.toHaveText(/^widget /);
  await page.getByRole('button', { name: 'Palette' }).click();
  await expect(page.locator('.palette-tag[data-tag="wd_clockface"]')).toBeVisible();
  // Sized from its content's reach, 18×10, so the box fits inside it.
  await dropTag(page, 'wd_clockface', 200, 20);
  await expect.poll(async () => bufferText(page, SCREEN)).toMatch(/<wd_clockface name="clockface_\d+" x="200" y="20" width="18" height="10"/);
});
