/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/rebuild-on-save.spec.ts
 * Purpose: The project's editor build follows saved changes to globals.xml
 *          and the screens (U-1 WO4), each from a fresh load:
 *          - the U-1 user test's blocker: a label bound with Declare a
 *            subject… outgrows the loaded build, the canvas says saving
 *            rebuilds it, and once saved it draws with nothing refused;
 *          - a screen fixed with Add `<view>` and saved: the failed build's
 *            error leaves Problems once the build follows;
 *          - a save that changes no capacity requests a build that reuses
 *            the loaded one: the module is not swapped.
 * Description: Each project is written by hand into the worktree's git-ignored
 *              tmp/ and served as the session's fixture (`startDesign` copies
 *              it), with the runner's Emscripten in reach: the project's own
 *              build is what is under test. They skip with a message without
 *              one. Headless, port 0.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, openFile, selectedNames } from './support/shell';

const MAIN = 'screens/screen_main.xml';
const GLOBALS = 'globals.xml';
const FONT = 'u8g2_font_6x10_tr';
const PROJECT =
  '<?xml version="1.0" encoding="UTF-8"?>\n<u8g2gl schema="0.7" name="rebuild" version="0.1.0">\n    <targets>\n' +
  '        <target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n    </targets>\n</u8g2gl>\n';
/** The label's font, and no subject. */
const FONT_ONLY = `<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n    <fonts>\n        <builtin name="${FONT}" />\n    </fonts>\n</globals>\n`;
/** One label, unbound: the project's build has no binding slot to give. */
const LABELLED =
  '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n    <view>\n' +
  `        <u8g2gl_label name="label_1" x="0" y="0" width="60" height="12" font="${FONT}" text="Hi" />\n` +
  '    </view>\n</screen>\n';
/** A screen with no <view>. */
const NO_VIEW = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n</screen>\n';
/** Every wait on the project's build: its first one compiles the framework. */
const BUILD_TIMEOUT = 400_000;
/** The canvas's text for a scene the loaded build is out of date for (OUT_OF_DATE_BANNER). */
const OUT_OF_DATE_BANNER = "The canvas's editor build is out of date for this scene: save to rebuild.";

let session: DesignSession | undefined;
let scratch: string | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
  if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

// start
// Writes a project by hand into a fresh folder under tmp/, serves it with the
// runner's toolchain in reach, and opens the designer once its Explorer lists
// the screen. Nothing is clicked.
async function start(page: Page, files: Readonly<Record<string, string>>): Promise<DesignSession> {
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  scratch = mkdtempSync(join(REPO, 'tmp', 'e2e', 'rebuild-on-save-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(scratch, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(scratch, ...path.split('/')), text);
  }
  session = await startDesign({ fixture: scratch, toolchain: true });
  await page.goto(session.url);
  await expect(page.locator(`.sidebar .file[data-path="${MAIN}"]`)).toBeVisible();
  return session;
}

// errors
// The Problems rows the session holds that are errors, as code and file.
function errors(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as TestHandle).__u8g2gl.problems
      .get()
      .filter((row) => row.severity === 'error')
      .map((row) => `${row.code} ${row.file}`),
  );
}

// loadedHash
// The hash of the project build the canvas draws with, once the indicator is
// `current`; undefined in any other state.
function loadedHash(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    const status = (window as unknown as TestHandle).__u8g2gl.wasm.status.get();
    return status.kind === 'current' ? status.hash : undefined;
  });
}

// outputCount
// How many Output lines contain a text.
function outputCount(page: Page, text: string): Promise<number> {
  return page.evaluate((t) => (window as unknown as TestHandle).__u8g2gl.output.get().filter((line) => line.includes(t)).length, text);
}

// read
// A project file's text on disk, or undefined while it does not exist.
function read(path: string): string | undefined {
  return session !== undefined && existsSync(session.file(path)) ? session.read(path) : undefined;
}

test('a label bound with Declare a subject… outgrows the loaded build: the canvas says saving rebuilds it, and once saved it draws', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  await start(page, { 'u8g2gl.xml': PROJECT, [GLOBALS]: FONT_ONLY, [MAIN]: LABELLED });
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: BUILD_TIMEOUT });
  const built = await loadedHash(page);
  expect(built).toBeDefined();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  expect(await errors(page)).toEqual([]);

  // --- Declare a subject… on the label's bind_text, as WO3 offers it ---
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
  await clickCanvas(page, 4, 4);
  await expect.poll(async () => (await selectedNames(page)).names).toEqual(['label_1']);
  const field = page.locator('.property-panel .field[data-field="bind_text"]');
  await field.getByRole('button', { name: 'bind_text: Declare a subject…' }).click();
  const form = field.getByRole('form', { name: 'Declare a subject' });
  await expect(form.getByLabel('Subject name')).toHaveValue('label_1_text');
  await form.getByRole('button', { name: 'Declare' }).click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('bind_text="label_1_text"');
  await expect.poll(() => bufferText(page, GLOBALS)).toContain('<string name="label_1_text" />');

  // --- Before saving: the build is out of date for the scene, said as such ---
  const banner = page.locator('.canvas-out-of-date');
  await expect(banner).toBeVisible();
  await expect(banner.locator('span')).toHaveText(OUT_OF_DATE_BANNER);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'true');
  await expect(page.locator('.canvas-banner', { hasText: 'refused' })).toHaveCount(0);
  expect(await errors(page)).toEqual([]);

  // --- Its Save saves both files; the build follows, and the canvas draws ---
  await banner.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => read(GLOBALS)).toContain('<string name="label_1_text" />');
  await expect.poll(() => read(MAIN)).toContain('bind_text="label_1_text"');
  // One poll for both conditions: while the rebuild runs the status is not
  // 'current', so loadedHash() is undefined, which alone already differs from
  // `built`. Waiting for "differs" and then "defined" separately let the first
  // pass mid-build and left the second only the default 5 s for the build.
  await expect.poll(async () => {
    const hash = await loadedHash(page);
    return hash !== undefined && hash !== built;
  }, { timeout: BUILD_TIMEOUT }).toBe(true);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect(banner).toBeHidden();
  await expect(page.locator('.canvas-banner')).toHaveCount(0);
  expect(await errors(page)).toEqual([]);
});

test('a screen fixed with Add <view> and saved: the failed editor build’s error leaves Problems once the build follows', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  await start(page, { 'u8g2gl.xml': PROJECT, [MAIN]: NO_VIEW });
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'failed', { timeout: BUILD_TIMEOUT });

  // --- The canvas's fix, from a fresh load, saved ---
  await page.locator('.canvas-missing-view').getByRole('button', { name: 'Add <view>' }).click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('<view>');
  expect(await page.evaluate(async (p) => (window as unknown as TestHandle).__u8g2gl.save(p), MAIN)).toBe('saved');

  // --- The build follows the save: no error stays behind, the build's least of all ---
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: BUILD_TIMEOUT });
  await expect.poll(() => errors(page)).toEqual([]);
  await expect(page.locator('.problem[data-code="U8G2GL_EDITOR_BUILD"]')).toHaveCount(0);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('a save that changes no capacity requests a build, which reuses the loaded one: the module is not swapped', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  await start(page, { 'u8g2gl.xml': PROJECT, [GLOBALS]: FONT_ONLY, [MAIN]: LABELLED });
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: BUILD_TIMEOUT });
  const built = await loadedHash(page);
  expect(built).toBeDefined();
  // The module the canvas draws with, kept in the page to compare by identity.
  await page.evaluate(() => {
    (window as unknown as { loadedModule: unknown }).loadedModule = (window as unknown as TestHandle).__u8g2gl.wasm.module.get();
  });
  let requests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/build/editor-wasm')) requests += 1;
  });
  const checked = await outputCount(page, 'editor Wasm: current (');
  const loaded = await outputCount(page, 'editor Wasm: project renderer');

  // --- The label's text, changed and saved ---
  await openFile(page, MAIN);
  await page.evaluate((p) => {
    const model = (window as unknown as TestHandle).__u8g2gl.documents.modelOf(p);
    model?.pushEditOperations([], [{ range: model.getFullModelRange(), text: model.getValue().replace('text="Hi"', 'text="Hello"') }], () => null);
  }, MAIN);
  await expect.poll(() => bufferText(page, MAIN)).toContain('text="Hello"');
  expect(await page.evaluate(async (p) => (window as unknown as TestHandle).__u8g2gl.save(p), MAIN)).toBe('saved');

  // --- A build was requested and finished at the loaded hash, swapping nothing ---
  await expect.poll(() => requests, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect.poll(() => outputCount(page, 'editor Wasm: current ('), { timeout: BUILD_TIMEOUT }).toBeGreaterThan(checked);
  expect(await loadedHash(page)).toBe(built);
  expect(await outputCount(page, 'editor Wasm: project renderer')).toBe(loaded);
  expect(
    await page.evaluate(() => (window as unknown as { loadedModule: unknown }).loadedModule === (window as unknown as TestHandle).__u8g2gl.wasm.module.get()),
  ).toBe(true);
  // What the request cost, as the designer measured it from submission to finish.
  const line = await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.output.get().filter((l) => l.includes('editor Wasm: current (')).at(-1));
  test.info().annotations.push({ type: 'same-hash build', description: line ?? '' });
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  expect(await errors(page)).toEqual([]);
});
