/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/new-folder.static.ts
 * Purpose: "New project in a folder" (H-1 B4) as an author meets it: both
 *          layouts are `u8g2gl init`'s byte for byte and open at once, the
 *          sketch can be finished with what the designer shows, and no refusal
 *          or failure changes a thing in a folder that may hold their work.
 * Description: On a stubbed picker's folder (`support/stub-folder.ts`), in
 *              Chromium, the only engine of the three that opens folders. What
 *              the others show, and that it takes an account, are in
 *              accounts.static.ts. The page's picture, `new-folder.png`, is
 *              attached to the report.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseFrom } from '../support/menu-bar';
import { generateButton } from '../support/side-bar';
import { folder, outside, stubPicker, type StubWindow } from '../support/stub-folder';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const NAME = 'My-Board';

test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium opens folders');

const bar = (page: Page): Locator => page.getByRole('region', { name: 'Folder' });
const radio = (page: Page, name: string): Locator => page.getByRole('radio', { name });
const refusal = (page: Page): Locator => page.getByRole('alert');

// newPage
// The page, with a picker that gives a folder of a name.
async function newPage(page: Page, name = NAME): Promise<void> {
  await stubPicker(page, name);
  await page.goto('./?open=new-folder');
  await expect(page.getByRole('heading', { name: 'New project in a folder' })).toBeVisible();
}

async function choose(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Choose a folder…' }).click();
}

// byInit
// What `u8g2gl init` writes in a folder of the same name.
//   layout — its option
function byInit(layout: '--arduino' | '--platformio'): Record<string, string> {
  const root = test.info().outputPath(`init${layout}`, NAME);
  mkdirSync(dirname(root), { recursive: true });
  execFileSync(process.execPath, [CLI, 'init', NAME, layout], { cwd: dirname(root), stdio: 'pipe' });
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

test('from the menu: an Arduino sketch, byte for byte init’s, opens at once, and a reload offers it again', async ({ page }) => {
  await stubPicker(page, NAME);
  await page.goto('./?sample=smoke');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await chooseFrom(page, 'File', 'New project in a folder…');
  await expect(radio(page, 'Arduino sketch')).toBeChecked();
  await expect(page.locator('main')).toContainText('can make a new one');
  const shot = test.info().outputPath('new-folder.png');
  await page.screenshot({ path: shot });
  await test.info().attach('new-folder', { path: shot, contentType: 'image/png' });
  await choose(page);

  await expect(bar(page)).toContainText(`${NAME} (project in src/u8g2gl)`);
  await expect(bar(page).getByRole('status')).toContainText(`${NAME}.ino, in place of FILL_IN_DISPLAY`);
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  expect(await folder(page, NAME)).toEqual(byInit('--arduino'));

  await expect(page).toHaveURL(/\?open=folder$/);
  await page.reload();
  await page.getByRole('button', { name: `Reopen ${NAME}` }).click();
  await expect(bar(page)).toContainText(NAME);
  await expect(bar(page).getByRole('status')).toHaveCount(0);
});

test('from the open-folder page, by keyboard alone: a PlatformIO project, byte for byte init’s, beside what was there', async ({ page }) => {
  await stubPicker(page, NAME);
  await page.goto('./?open=folder');
  await outside(page, { 'notes/todo.txt': 'mine' }, NAME);
  await page.getByRole('link', { name: 'New project in a folder…' }).click();
  await expect(radio(page, 'Arduino sketch')).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(radio(page, 'Arduino sketch')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(radio(page, 'PlatformIO')).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(bar(page).getByRole('status')).toContainText('src/main.cpp');
  expect(await folder(page, NAME)).toEqual({ ...byInit('--platformio'), 'notes/todo.txt': 'mine' });
});

test('from no display to a finished sketch, with what the designer shows', async ({ page }) => {
  await newPage(page);
  await choose(page);

  // --- The canvas leads to the picker, and the target then shows the code ---
  await page.locator('.canvas-no-display').getByRole('button', { name: 'Choose a display…' }).click();
  const form = page.locator('.project-form[data-form-file="u8g2gl.xml"]');
  await form.getByRole('textbox', { name: 'Search the setup name' }).fill('ssd1306 128x64 noname hw_i2c');
  await form.locator(`.display-option[data-setup="${DISPLAY}"]`).click();
  await page.getByRole('button', { name: 'Use this display' }).click();
  const snippet = form.locator('.constructor-snippet');
  await expect(snippet.getByRole('button', { name: 'Copy' })).toBeVisible();
  const code = (await snippet.locator('.snippet-text').textContent()) ?? '';

  // --- Generate saves the choice and writes the C++ beside the sketch ---
  await generateButton(page).click();
  await expect(bar(page).getByRole('status')).toContainText(/^Generated into generated\//, { timeout: 20_000 });
  const files = await folder(page, NAME);
  expect(files['src/u8g2gl/generated/ui.hpp']).toBeDefined();
  expect(files[`${NAME}.ino`], 'the author’s own file').toBe(byInit('--arduino')[`${NAME}.ino`]);

  // --- The lines the bar speaks of are the ones the sketch lacks: with them it is init --display's ---
  const lines = code.split('\n');
  const wanted = [...lines.filter((line) => line.startsWith('#define DISPLAY_')), lines.find((line) => line.startsWith(`${DISPLAY} display(`))];
  const withDisplay = test.info().outputPath('with-display', NAME);
  mkdirSync(dirname(withDisplay), { recursive: true });
  execFileSync(process.execPath, [CLI, 'init', NAME, '--arduino', '--display', DISPLAY], { cwd: dirname(withDisplay), stdio: 'pipe' });
  const finished = readFileSync(join(withDisplay, `${NAME}.ino`), 'utf8').split('\n');
  expect(wanted).toHaveLength(4);
  for (const line of wanted) expect(finished).toContain(line);
});

test('a name the Arduino IDE refuses is refused with nothing written, and PlatformIO takes it', async ({ page }) => {
  await newPage(page, 'my board');
  await choose(page);
  await expect(refusal(page)).toContainText('can’t open a sketch called “my board”');
  expect(await folder(page, 'my board')).toEqual({});
  await radio(page, 'PlatformIO').check();
  await choose(page);
  await expect(bar(page)).toContainText('my board');
});

for (const [where, path] of [['the folder itself', 'u8g2gl.xml'], ['the sketch’s src/u8g2gl', 'src/u8g2gl/u8g2gl.xml']] as const) {
  test(`a project already in ${where}: nothing is written, and it can be opened instead`, async ({ page }) => {
    await newPage(page);
    const project = { [path]: '<u8g2gl schema="1.0" name="theirs" version="0.1.0">\n    <targets>\n        <target name="main" />\n    </targets>\n</u8g2gl>\n' };
    await outside(page, project, NAME);
    await choose(page);
    await expect(refusal(page)).toContainText('already a U8G2GL project');
    expect(await folder(page, NAME)).toEqual(project);
    await page.getByRole('button', { name: 'Open that project' }).click();
    await expect(bar(page)).toContainText(NAME);
    await expect(bar(page).getByRole('status')).toHaveCount(0);
    await expect(page).toHaveTitle(/^theirs/);
    expect(await folder(page, NAME)).toEqual(project);
  });
}

test('files in the way are named, and none is touched', async ({ page }) => {
  await newPage(page);
  const theirs = { [`${NAME}.ino`]: 'void setup() {}', 'src/u8g2gl/globals.xml': '<mine/>' };
  await outside(page, theirs, NAME);
  await choose(page);
  await expect(refusal(page)).toContainText(`“${NAME}” already has src/u8g2gl/globals.xml, ${NAME}.ino`);
  await expect(page.getByRole('button', { name: 'Open that project' })).toHaveCount(0);
  expect(await folder(page, NAME)).toEqual(theirs);
});

test('a failure part-way takes back what was made, and only that; the next try works', async ({ page }) => {
  await newPage(page);
  await outside(page, { 'src/theirs.h': '// mine' }, NAME);
  await page.evaluate((starter) => {
    const type = FileSystemFileHandle.prototype;
    const original = type.createWritable;
    type.createWritable = function (this: FileSystemFileHandle, ...args) {
      if (this.name === starter) {
        type.createWritable = original;
        return Promise.reject(new DOMException('The disk is full.', 'QuotaExceededError'));
      }
      return original.apply(this, args);
    };
  }, `${NAME}.ino`);
  await choose(page);
  await expect(refusal(page)).toContainText('The project was not created.');
  await expect(refusal(page)).toContainText('not enough space');
  await expect(refusal(page)).toContainText('The folder is as it was.');
  expect(await folder(page, NAME)).toEqual({ 'src/theirs.h': '// mine' });
  // Folders too: only the one that was there is left.
  const inside = await page.evaluate(async (name) => {
    const src = await (await (await navigator.storage.getDirectory()).getDirectoryHandle(name)).getDirectoryHandle('src');
    const names: string[] = [];
    for await (const [entry] of (src as unknown as { entries(): AsyncIterable<[string, unknown]> }).entries()) names.push(entry);
    return names;
  }, NAME);
  expect(inside).toEqual(['theirs.h']);

  await choose(page);
  await expect(bar(page)).toContainText(NAME);
  expect(await folder(page, NAME)).toEqual({ ...byInit('--arduino'), 'src/theirs.h': '// mine' });
});

test('the picker closed, or permission refused: said in words, and the choice is kept', async ({ page }) => {
  await newPage(page);
  await radio(page, 'PlatformIO').check();
  await page.evaluate(() => void ((window as unknown as StubWindow).refusePicker = true));
  await choose(page);
  await expect(refusal(page)).toContainText('No folder was opened');
  await expect(radio(page, 'PlatformIO')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toBeEnabled();
});

test('at 1024 by 768, with wider fonts than a Mac’s, the page and the bar after it fit', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await newPage(page);
  const widen = (): Promise<unknown> => page.addStyleTag({ content: '* { letter-spacing: 1px !important; }' });
  await widen();
  const card = page.locator('.open-zip-card');
  await expect(card).toBeInViewport({ ratio: 1 });
  expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await choose(page);
  const status = bar(page).getByRole('status');
  await expect(status).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
  const shot = test.info().outputPath('new-folder-opened-1024.png');
  await page.screenshot({ path: shot });
  await test.info().attach('new-folder-opened-1024', { path: shot, contentType: 'image/png' });
});
