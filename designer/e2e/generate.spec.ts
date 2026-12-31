/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/generate.spec.ts
 * Purpose: Generate in the local designer (ui_spec §6, U-5), from its button and
 *          from the Menu: it
 *          saves first and writes byte for byte what `u8g2gl generate` writes;
 *          a conflict, a file of the author's own and a project with errors
 *          each write nothing and say why in Output; a generated file the author
 *          has edited is replaced only when they say so; and the files it writes
 *          reload no document and start no build.
 * Description: Against the real `u8g2gl design`, with no toolchain. What the
 *              server refuses from any other page is
 *              cli/test/node/design/generate-job.test.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { bufferText, openFile, openShell, placeCaret } from './support/shell';
import { chooseFrom, openMenu } from './support/menu-bar';
import { generateButton } from './support/side-bar';

/** The first tutorial's project: one screen, one label, no widget. */
const PROJECT = join(REPO, 'examples', '01_FirstScreen', 'src', 'u8g2gl');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const SCREEN = 'screens/screen_main.xml';
const GLOBALS = 'globals.xml';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

const output = (page: Page) => page.locator('pre.output');

// filesUnder
// A directory's files and their bytes; empty when it does not exist.
function filesUnder(dir: string): Record<string, string> {
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile()).map(({ name }) => [name, readFileSync(join(dir, name), 'latin1')]));
}

// edit
// An unsaved edit that leaves the document well formed: a comment after its first line.
//   path — a file that starts with an XML declaration
async function edit(page: Page, path: string): Promise<void> {
  await openFile(page, path);
  await placeCaret(page, path, '<?xml version="1.0" encoding="UTF-8"?>', 38);
  await page.keyboard.type('<!-- mine -->');
  await expect(page.locator('.unsaved-save')).toBeVisible();
}

test('Save and generate saves the edit, writes what the command writes, and says so in Output @cross-browser', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'] });
  await openShell(page, session.url);
  await expect((await openMenu(page, 'File')).getByRole('menuitem')).toHaveText(['Save all', 'Generate', 'Save as PNG›']);
  await page.keyboard.press('Escape');
  await edit(page, GLOBALS);
  await expect((await openMenu(page, 'File')).getByRole('menuitem')).toHaveText(['Save all', 'Save and generate', 'Save as PNG›']);
  await page.keyboard.press('Escape');

  // --- Step 1: By the button, with the keyboard: the result shows with nothing opened, and focus stays ---
  const button = generateButton(page);
  await expect(button).toHaveAttribute('title', /^Save your unsaved edits/);
  await button.focus();
  await page.keyboard.press('Enter');
  const result = page.locator('.status-bar').getByRole('status').filter({ hasText: 'Generated' });
  await expect(result).toHaveText(/^✓ Generated: \d+ files written$/);
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('title', /^Write the C\+\+/);
  await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'Output' })).toHaveCount(0);

  // --- Every file and the counts are in Output, which the result opens ---
  await result.getByRole('button').click();
  await expect(output(page)).toBeVisible();
  await expect(output(page)).toContainText(/Generated into generated\/ for target 'main': (\d+) created, 0 updated, 0 unchanged, 0 deleted\./);
  await expect(output(page)).toContainText('created generated/ui.hpp');
  expect(session.read(GLOBALS)).toContain('<!-- mine -->');
  await expect(page.locator('.unsaved-save')).toHaveCount(0);

  // --- Step 2: The command, on a copy of what was saved, writes the same bytes ---
  const copy = join(dirname(session.project), 'copy');
  mkdirSync(copy);
  cpSync(session.project, copy, { recursive: true });
  rmSync(join(copy, 'generated'), { recursive: true });
  expect(spawnSync(process.execPath, [CLI, 'generate', copy]).status).toBe(0);
  const written = filesUnder(join(session.project, 'generated'));
  expect(Object.keys(written).length).toBeGreaterThan(5);
  expect(written).toEqual(filesUnder(join(copy, 'generated')));

  // --- Step 3: Again, from the Menu, with nothing to do ---
  await chooseFrom(page, 'File', 'Generate');
  await expect(result).toHaveText('✓ Generated: nothing changed');
  await expect(output(page)).toContainText(/0 created, 0 updated, \d+ unchanged, 0 deleted\./);
});

test('an edit whose file changed on disk stops Generate before anything is written', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'] });
  await openShell(page, session.url);
  await edit(page, SCREEN);
  await edit(page, GLOBALS);
  const before = session.read(SCREEN);
  const theirs = session.read(GLOBALS).replace('<globals>', '<globals>\n    <!-- theirs -->');
  session.write(GLOBALS, theirs);
  await chooseFrom(page, 'File', 'Save and generate');
  await expect(output(page)).toContainText('Nothing was written: globals.xml changed or was deleted on disk while you were editing.');
  await expect(page.locator('.conflict-bar')).toBeVisible();
  expect(session.read(GLOBALS)).toBe(theirs);
  expect(session.read(SCREEN)).toBe(before);
  expect(existsSync(session.file('generated'))).toBe(false);
});

test('a file of the author’s own is kept and named, and a project with errors writes nothing', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'], files: { 'generated/ui.hpp': '// my own\n' } });
  await openShell(page, session.url);
  await generateButton(page).click();
  await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'Output' })).toBeVisible();
  await expect(page.locator('.generated')).toHaveText('✕ Generate stopped: see Output');
  await expect(output(page)).toContainText('Nothing was written, because Generate would replace generated/ui.hpp, which U8G2GL did not generate.');
  expect(filesUnder(session.file('generated'))).toEqual({ 'ui.hpp': '// my own\n' });

  rmSync(session.file('generated'), { recursive: true });
  session.write(SCREEN, session.read(SCREEN).replace('<u8g2gl_label', '<u8g2gl_lable'));
  await chooseFrom(page, 'File', 'Generate');
  await expect(output(page)).toContainText(/screens\/screen_main\.xml:\d+:\d+: error: /);
  await expect(output(page)).toContainText(/Generation refused: \d+ error\(s\)\. Nothing was written; see Problems\./);
  expect(existsSync(session.file('generated'))).toBe(false);
});

/** The question before an edited file is replaced. */
const question = (page: Page) => page.getByRole('alertdialog', { name: 'Replace your changes?' });

// pictured
// Keeps a picture of the question when a run asks for them (U8G2GL_PICTURES=<folder>).
async function pictured(page: Page, name: string): Promise<void> {
  if (process.env.U8G2GL_PICTURES !== undefined) await page.screenshot({ path: join(process.env.U8G2GL_PICTURES, `${name}.png`) });
}

test('an edited generated file is replaced only when the author says so @cross-browser', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'] });
  const { read, write, file } = session;
  await openShell(page, session.url);
  const result = page.locator('.generated');
  await generateButton(page).click();
  await expect(result).toHaveText(/^✓ Generated: \d+ files written$/);
  const generated = filesUnder(file('generated'));

  // --- Step 1: Cancel has the focus, writes nothing and gives the focus back ---
  const mine = `${read('generated/ui.cpp')}// mine\n`;
  write('generated/ui.cpp', mine);
  rmSync(file('generated/ui.hpp'));
  await generateButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(question(page)).toContainText('You’ve edited generated/ui.cpp since it was generated. If you go on, your changes will be lost.');
  await expect(question(page).getByRole('link', { name: /^Customise with C\+\+/ })).toHaveAttribute('href', /\/docs\/reference\/customising-with-cpp\.md$/);
  await expect(question(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await pictured(page, 'local-one-file');
  await page.keyboard.press('Enter');
  await expect(result).toHaveText('Generate cancelled');
  await expect(question(page)).toHaveCount(0);
  await expect(generateButton(page)).toBeFocused();
  expect(filesUnder(file('generated'))).toEqual({ ...Object.fromEntries(Object.entries(generated).filter(([name]) => name !== 'ui.hpp')), 'ui.cpp': mine });
  await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'Output' })).toHaveCount(0);

  // --- Step 2: Escape is Cancel ---
  await generateButton(page).click();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toHaveCount(0);
  expect(read('generated/ui.cpp')).toBe(mine);

  // --- Step 3: Edited while the question is open: asked again, and nothing lost ---
  await generateButton(page).click();
  await expect(question(page)).toBeVisible();
  write('generated/ui.cpp', `${mine}// and this\n`);
  await question(page).getByRole('button', { name: 'Replace' }).click();
  await expect(question(page)).toContainText('A file was edited while this question was open, so nothing has been replaced yet.');
  await pictured(page, 'local-edited-again');
  expect(read('generated/ui.cpp')).toBe(`${mine}// and this\n`);
  expect(existsSync(file('generated/ui.hpp'))).toBe(false);

  // --- Step 4: Replace ---
  await question(page).getByRole('button', { name: 'Replace' }).click();
  await expect(result).toHaveText('✓ Generated: 2 files written');
  expect(filesUnder(file('generated'))).toEqual(generated);
});

test('many edited files are named in part and counted, and nothing is asked when nothing was typed', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'] });
  const { read, write, file } = session;
  await openShell(page, session.url);
  const result = page.locator('.generated');
  await generateButton(page).click();
  await expect(result).toHaveText(/^✓ Generated: \d+ files written$/);
  const generated = filesUnder(file('generated'));
  const texts = Object.keys(generated).map((name) => [`generated/${name}`, read(`generated/${name}`)] as const);

  // --- A checkout with CRLF, and a file from a version before fingerprints: no question ---
  for (const [path, text] of texts) write(path, text.replaceAll('\n', '\r\n'));
  const header = texts.find(([path]) => path === 'generated/ui.hpp')?.[1] ?? '';
  write('generated/ui.hpp', `${header.replace(/^\/\/ fingerprint: .*\n/m, '')}// mine\n`);
  await generateButton(page).click();
  await expect(result).toHaveText(`✓ Generated: ${Object.keys(generated).length} files written`);
  expect(filesUnder(file('generated'))).toEqual(generated);

  // --- Every file edited ---
  for (const [path, text] of texts) write(path, `${text}// mine\n`);
  await generateButton(page).click();
  await expect(question(page).getByRole('listitem')).toHaveCount(4);
  await expect(question(page).getByRole('listitem').last()).toHaveText(`and ${Object.keys(generated).length - 3} more`);
  await pictured(page, 'local-many-files');
  await question(page).getByRole('button', { name: 'Replace' }).click();
  await expect(result).toHaveText(`✓ Generated: ${Object.keys(generated).length} files written`);
  expect(filesUnder(file('generated'))).toEqual(generated);
});

test('while it runs the button says so, once, and a second press or the Menu starts nothing', async ({ page }) => {
  session = await startDesign({ fixture: PROJECT, remove: ['generated'] });
  await openShell(page, session.url);
  // The answer is held back, so the running state lasts as long as the test looks at it.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = 0;
  await page.route('**/api/build/generate', async (route) => {
    asked += 1;
    await held;
    await route.continue();
  });
  const button = generateButton(page);
  const spoken = page.locator('.activity-bar').getByRole('status');
  await expect(spoken).toHaveText('');
  await button.click();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(button).toBeDisabled();
  await expect(button.locator('[data-icon]')).toHaveAttribute('data-icon', 'loader-circle');
  await expect(spoken).toHaveText('Generating…');
  await button.click({ force: true });
  await expect((await openMenu(page, 'File')).getByRole('menuitem', { name: 'Generate' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  release();
  await expect(page.locator('.generated')).toHaveText(/^✓ Generated: /);
  await expect(button).toHaveAttribute('aria-busy', 'false');
  await expect(spoken).toHaveText('');
  expect(asked).toBe(1);
});

test('generated files reload no document and start no build, even in an output directory of their own', async ({ page }) => {
  const xml = readFileSync(join(PROJECT, 'u8g2gl.xml'), 'utf8').replace(/\s*<output [^>]*\/>/, '');
  session = await startDesign({ fixture: PROJECT, files: { 'u8g2gl.xml': xml.replace('</u8g2gl>', '    <output dir="firmware/ui" />\n</u8g2gl>') } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'none', { timeout: 30_000 });
  const count = (text: string): Promise<number> =>
    page.evaluate((needle) => (window as unknown as TestHandle).__u8g2gl.output.get().filter((line) => line.includes(needle)).length, text);
  const builds = await count('editor Wasm: building');
  const text = await bufferText(page, SCREEN);
  const version = (): Promise<number | undefined> =>
    page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.getVersionId(), SCREEN);
  const opened = await version();

  await chooseFrom(page, 'File', 'Generate');
  await expect(page.locator('.generated button')).toHaveAttribute('title', /^Generated into firmware\/ui\//);
  // Long enough for the watcher's events and for any build they would start.
  await page.waitForTimeout(1500);
  expect(await count('editor Wasm: building')).toBe(builds);
  expect(await count('Generated into')).toBe(1);
  expect(await bufferText(page, SCREEN)).toBe(text);
  expect(await version()).toBe(opened);
  await expect(page.locator('.conflict-bar')).toHaveCount(0);
});
