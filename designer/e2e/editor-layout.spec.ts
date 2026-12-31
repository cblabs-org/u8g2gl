/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/editor-layout.spec.ts
 * Purpose: The editor area's layout in the local designer (ui_spec §6): an
 *          author who puts the canvas above the XML finds it so after
 *          `u8g2gl design` has been stopped and started again, with no file
 *          open or with one; and Reset layout puts everything back without
 *          losing an open file or an unsaved edit. A tab left open across the
 *          restart, which now finds a server at its old address, is told as
 *          plainly as before that its session is over.
 * Description: Against the real `u8g2gl design`. A restart is a new server
 *              process on the port the last one had, as `design` takes its
 *              own port again; the port itself is design-command.test.ts's.
 *              What storage may hold, and the engines, are
 *              editor-layout.static.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { REPO, startDesign, type DesignSession, type StartOptions } from './support/design-session';
import { dragDivider, dragTab, groupOf, groups } from './support/editor-area';
import { bufferText, openFile, openShell, placeCaret } from './support/shell';
import { chooseFrom } from './support/menu-bar';

/** The first tutorial's project: one screen, one label. */
const PROJECT: StartOptions = { fixture: join(REPO, 'examples', '01_FirstScreen', 'src', 'u8g2gl') };
const SCREEN = 'screens/screen_main.xml';
const [CANVAS, XML, PROBLEMS] = ['Canvas', 'screen_main.xml', 'Problems'];

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// restart
// Stops the server and starts another at the same address, as running the command again does.
async function restart(): Promise<DesignSession> {
  if (session === undefined) throw new Error('nothing to restart');
  const port = Number(new URL(session.url).port);
  await session.stop();
  session = await startDesign({ ...PROJECT, port });
  expect(new URL(session.url).port).toBe(String(port));
  return session;
}

// tabNames
// The tabs of each group on screen.
const tabNames = async (page: Page): Promise<ReadonlyArray<readonly string[]>> => (await groups(page)).map(({ tabs }) => tabs);

test('the canvas above the XML survives a restart of the server, sizes and all, with no file open @cross-browser', async ({ page }) => {
  session = await startDesign(PROJECT);
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await dragTab(page, XML, 'bottom', CANVAS);
  await dragDivider(page, CANVAS, 90);
  const left = await groups(page);
  expect(left.map(({ tabs }) => tabs)).toEqual([[CANVAS], [XML], [PROBLEMS, 'Output']]);

  // --- Another server, the same browser: no file is open, and the first one goes beneath ---
  await openShell(page, (await restart()).url);
  expect(await tabNames(page)).toEqual([[CANVAS], [PROBLEMS, 'Output']]);
  await openFile(page, SCREEN);
  const found = await groups(page);
  expect(found.map(({ tabs }) => tabs)).toEqual([[CANVAS], [XML], [PROBLEMS, 'Output']]);
  for (const [index, box] of found.entries()) {
    expect(Math.abs(box.y - (left[index]?.y ?? 0)), `${box.tabs[0]} is where it was`).toBeLessThanOrEqual(2);
    expect(Math.abs(box.height - (left[index]?.height ?? 0)), `${box.tabs[0]} is as tall as it was`).toBeLessThanOrEqual(2);
  }

  // --- Its last tab closed and opened again takes the same place and size ---
  await page.locator('.dv-tab', { hasText: XML }).locator('.dv-default-tab-action').click();
  await expect.poll(() => tabNames(page)).toEqual([[CANVAS], [PROBLEMS, 'Output']]);
  await openFile(page, SCREEN);
  expect(await groups(page)).toEqual(found);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('nothing about the project is stored, and nothing at all until something is rearranged', async ({ page }) => {
  session = await startDesign(PROJECT);
  await openShell(page, session.url);
  const stored = (): Promise<string | null> => page.evaluate(() => localStorage.getItem('u8g2gl.editor-layout'));
  await openFile(page, SCREEN);
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.locator('.dv-tab', { hasText: 'Output' }).click();
  expect(await stored()).toBeNull();
  await dragTab(page, XML, 'bottom', CANVAS);
  await expect.poll(stored).not.toBeNull();
  expect(await stored()).not.toMatch(/screen|xml|first/i);
});

test('Reset layout puts everything back at once, keeps the file, its editor and its unsaved edit, and is forgotten by the next start', async ({ page }) => {
  session = await startDesign(PROJECT);
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  const first = await groups(page);

  await dragTab(page, XML, 'bottom', CANVAS);
  await dragTab(page, PROBLEMS, 'left', CANVAS);
  await placeCaret(page, SCREEN, '<', 1);
  await page.keyboard.type('!');
  const edited = await bufferText(page, SCREEN);
  const host = page.locator(`.editor-host[data-editor-path="${SCREEN}"]`);
  await expect(host).toHaveAttribute('data-dirty', 'true');
  await host.locator('.monaco-editor').first().evaluate((editor) => editor.setAttribute('data-before-reset', ''));
  await page.locator('.dv-tab', { hasText: 'Output' }).locator('.dv-default-tab-action').click();
  await expect(page.locator('.dv-tab', { hasText: 'Output' })).toHaveCount(0);

  await chooseFrom(page, 'View', 'Reset layout');
  await expect.poll(() => groups(page)).toEqual(first);
  await expect(host).toHaveAttribute('data-dirty', 'true');
  expect(await bufferText(page, SCREEN)).toBe(edited);
  expect(session.read(SCREEN), 'nothing was saved').not.toBe(edited);
  expect(await page.evaluate(() => localStorage.getItem('u8g2gl.editor-layout'))).toBeNull();

  // --- It is the same editor, moved and not made again, so its caret and its undo are too ---
  await expect(host.locator('.monaco-editor[data-before-reset]')).toBeVisible();
  await host.locator('.view-line').first().click();
  const mac = await page.evaluate(() => /Macintosh/.test(navigator.userAgent));
  await page.keyboard.press(mac ? 'Meta+z' : 'Control+z');
  await expect(host).toHaveAttribute('data-dirty', 'false');

  await openShell(page, (await restart()).url);
  await openFile(page, SCREEN);
  expect(await groups(page)).toEqual(first);
});

test('files down the whole of one side, beside the canvas and Problems both, open there again', async ({ page }) => {
  session = await startDesign(PROJECT);
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  // Problems beneath the canvas alone: the files then have the whole height.
  await dragTab(page, PROBLEMS, 'bottom', CANVAS);
  await dragTab(page, 'Output', 'bottom', CANVAS);
  const left = await groups(page);
  await openShell(page, (await restart()).url);
  await openFile(page, SCREEN);
  const found = await groups(page);
  expect(found.map(({ tabs }) => tabs)).toEqual(left.map(({ tabs }) => tabs));
  const [was, is] = [left, found].map((boxes) => boxes.find(({ tabs }) => tabs.includes(XML)));
  expect(Math.abs((is?.height ?? 0) - (was?.height ?? 0))).toBeLessThanOrEqual(2);
  expect(Math.abs((is?.width ?? 0) - (was?.width ?? 0))).toBeLessThanOrEqual(2);
});

test('a closed Canvas comes back at the next start in the place it had, and Reset layout brings it back at once', async ({ page }) => {
  session = await startDesign(PROJECT);
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await dragTab(page, XML, 'left', CANVAS);
  const arranged = await groups(page);
  const close = (): Promise<void> => page.locator('.dv-tab', { hasText: CANVAS }).locator('.dv-default-tab-action').click();
  await close();
  // Something else is moved while it is closed, and remembered.
  await dragDivider(page, XML, -60);
  const problems = await groupOf(page, PROBLEMS);

  await openShell(page, (await restart()).url);
  await openFile(page, SCREEN);
  expect(await tabNames(page)).toEqual(arranged.map(({ tabs }) => tabs));
  expect((await groupOf(page, CANVAS)).x).toBeGreaterThan((await groupOf(page, XML)).x);
  expect(Math.abs((await groupOf(page, PROBLEMS)).height - problems.height)).toBeLessThanOrEqual(1);

  await close();
  // With the canvas closed, a file still opens.
  await page.locator('.dv-tab', { hasText: XML }).locator('.dv-default-tab-action').click();
  await openFile(page, SCREEN);
  await chooseFrom(page, 'View', 'Reset layout');
  await expect.poll(() => tabNames(page)).toEqual([[CANVAS], [PROBLEMS, 'Output'], [XML]]);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('a tab left open across a restart at the same address says its session is over, saves nothing, and reloads to the page that says why', async ({ page, context }) => {
  session = await startDesign(PROJECT);
  const old = session.url;
  await openShell(page, old);
  await openFile(page, SCREEN);
  await placeCaret(page, SCREEN, '<', 1);
  await page.keyboard.type('!');
  const { url, read } = await restart();
  const onDisk = read(SCREEN);

  const banner = page.locator('.session-banner[role="alert"]');
  await expect(banner).toContainText('The design server has stopped.');
  // The event stream tries again a second later, and meets the new server.
  const refused = page.waitForResponse((response) => response.url().includes('/api/events'));
  expect((await refused).status()).toBe(403);
  await expect(banner).toBeVisible();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.locator('.status-bar .not-saved')).toHaveText(`✕ not saved: ${SCREEN}`);
  expect(read(SCREEN)).toBe(onDisk);

  // --- The new session, beside it, is untroubled ---
  const fresh = await context.newPage();
  await openShell(fresh, url);
  await expect(fresh.locator('.session-banner')).toHaveCount(0);

  await page.goto(old);
  await expect(page.getByRole('heading')).toHaveText('This designer link needs a running session');
});
