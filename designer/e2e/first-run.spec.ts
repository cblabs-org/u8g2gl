/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/first-run.spec.ts
 * Purpose: The first run as an author meets it, from an empty folder: `u8g2gl
 *          init` with no display, then `u8g2gl design` on what it wrote. The
 *          canvas asks for a display rather than drawing a guess, its button
 *          opens the display picker, choosing one draws the empty screen, and
 *          a label dropped from the Palette is accepted, because init declared
 *          the default font. No step needs a hand edit.
 * Description: The folder is made by the built CLI's own `init`, under the
 *              worktree's git-ignored tmp/, and served as the session's
 *              fixture (`startDesign` copies it), with the runner's
 *              Emscripten, so the project's own editor build runs: it must
 *              wait for a display rather than fail, and build once one is
 *              saved. Skipped without Emscripten. Headless, port 0.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { bufferText, dropTag, openFile, openShell } from './support/shell';

const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const SCREEN = 'screens/screen_main.xml';
const I2C = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

let session: DesignSession | undefined;
let scratch: string | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
  if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

/** The editor Wasm indicator. */
const wasm = (page: Page) => page.locator('.status-item.wasm');

/** The Problems rows the session holds, as code and severity. */
const problems = (page: Page) =>
  page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().map((row) => [row.code, row.severity]));

test('init with no display, then design: choose a display from the canvas, and the first label is accepted', async ({ page }) => {
  // The project's own editor build runs, so the no-display state is proved
  // against the real build job rather than the no-toolchain fallback.
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);

  // --- A project as `u8g2gl init` writes it, with no display ---
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  scratch = mkdtempSync(join(REPO, 'tmp', 'e2e', 'first-run-'));
  execFileSync(process.execPath, [CLI, 'init', 'departures'], { cwd: scratch });
  session = await startDesign({ fixture: join(scratch, 'departures'), toolchain: true });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openShell(page, session.url);

  // --- The canvas asks for a display, and nothing is wrong, only unfinished ---
  const prompt = page.locator('.canvas-no-display');
  await expect(prompt).toBeVisible();
  await expect(prompt.locator('p').first()).toHaveText('Choose a display to start');
  await expect(page.locator('.canvas-frame-wrap')).toBeHidden();
  // The editor build settles calmly, waiting for a display, never "build failed".
  await expect(wasm(page)).toHaveAttribute('data-wasm', 'waiting', { timeout: 120_000 });
  await expect(wasm(page)).toHaveText('○ editor Wasm: waiting for a display');
  await expect.poll(() => problems(page)).toEqual([['U8G2GL_TARGET_NO_DISPLAY', 'warning']]);
  // The Explorer lists the target, though it has no display to describe.
  const explorer = page.getByRole('complementary', { name: 'Project', exact: true });
  await explorer.getByRole('button', { name: 'Show the sections of u8g2gl.xml' }).click();
  const sections = explorer.getByRole('tree', { name: 'Sections of u8g2gl.xml' });
  await expect(sections.getByRole('treeitem', { name: 'main' })).toBeVisible();

  // --- Its button opens the target's display picker; choosing writes setup ---
  const before = await bufferText(page, 'u8g2gl.xml');
  await prompt.getByRole('button', { name: 'Choose a display…' }).click();
  const picker = page.locator('.project-form[data-form-file="u8g2gl.xml"] .display-picker').first();
  await expect(picker.getByRole('textbox', { name: 'Search the setup name' })).toBeVisible();
  await picker.getByRole('textbox', { name: 'Search the setup name' }).fill('ssd1306 128x64 noname hw_i2c');
  await picker.locator(`.display-option[data-setup="${I2C}"]`).click();
  await page.getByRole('button', { name: 'Use this display' }).click();
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).not.toBe(before);
  expect(await bufferText(page, 'u8g2gl.xml')).toContain(I2C);
  // Saved, the u8g2gl.xml change rebuilds the project's editor Wasm, which now succeeds.
  await page.evaluate(async () => (window as unknown as TestHandle).__u8g2gl.save('u8g2gl.xml'));
  expect(session.read('u8g2gl.xml')).toContain(I2C);
  await expect(wasm(page)).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });

  // --- The canvas draws the empty main screen, and Problems is empty ---
  await openFile(page, SCREEN);
  await expect(prompt).toBeHidden();
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
  await expect(page.locator('.canvas-toolbar .dim')).toHaveText('128×64');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect.poll(() => problems(page)).toEqual([]);

  // --- A label dropped from the Palette is accepted: the default font is declared ---
  await page.getByRole('button', { name: /live/ }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const screen = await bufferText(page, SCREEN);
  await dropTag(page, 'u8g2gl_label', 10, 10);
  await expect.poll(() => bufferText(page, SCREEN)).not.toBe(screen);
  expect(await bufferText(page, SCREEN)).toMatch(/<u8g2gl_label name="label_1" [^>]*font="u8g2_font_6x10_tr"/);
  await expect(page.locator('.canvas-tip')).toBeHidden();
  await expect.poll(() => problems(page)).toEqual([]);
  expect(pageErrors).toEqual([]);
});
