/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/image-import.static.ts
 * Purpose: Importing a picture in the static designer: into a project open
 *          from a folder, and into one opened from a zip and downloaded
 *          again.
 * Description: The folder is a stubbed picker's (`support/stub-folder.ts`),
 *              in Chromium, the only engine of the three that opens folders.
 *              The zip is made and unpacked by the system's `zip` and `unzip`,
 *              and the CLI generates from what was downloaded.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { parseXbm } from '../../../cli/src/core/images/index';
import { chooseFrom } from '../support/menu-bar';
import { folder, outside, stubPicker } from '../support/stub-folder';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const PROJECT = join(REPO, 'examples', '01_FirstScreen', 'src', 'u8g2gl');

// filesOf
// A project's source files, as text.
function filesOf(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (name === 'generated') continue;
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

// drawn
// Waits for the open project's first live frame.
async function drawn(page: Page): Promise<void> {
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// adjustInverted
// "Adjust image…" on the globals.xml form, saved inverted.
async function adjustInverted(page: Page): Promise<void> {
  await page.click('.sidebar .file[data-path="globals.xml"]');
  await page.locator('.project-form[data-form-file="globals.xml"]').getByRole('button', { name: 'Adjust image…' }).click();
  const window = page.getByRole('dialog', { name: 'Adjust image' });
  await window.getByRole('checkbox', { name: 'Invert' }).check();
  await window.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(window).toBeHidden();
}

// dropPicture
// Drops a picture the page draws, black on the left, on the display, and adds it.
async function dropPicture(page: Page): Promise<void> {
  await dropOnly(page);
  const window = page.getByRole('dialog', { name: 'Import a picture' });
  await window.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(window).toBeHidden();
  await expect(page.locator('.sidebar')).toContainText('xbm_1');
}

// dropOnly
// The drop alone, which opens the window.
async function dropOnly(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(32, 16);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 32, 16);
    context.fillStyle = '#000';
    context.fillRect(0, 0, 16, 16);
    const data = new DataTransfer();
    data.items.add(new File([await canvas.convertToBlob({ type: 'image/png' })], 'badge.png'));
    const target = document.querySelector('.canvas-frame canvas.overlay')!;
    const box = target.getBoundingClientRect();
    const given = { bubbles: true, cancelable: true, clientX: box.x + box.width / 4, clientY: box.y + box.height / 4, dataTransfer: data };
    target.dispatchEvent(new DragEvent('dragover', given));
    target.dispatchEvent(new DragEvent('drop', given));
  });
}

test('a picture added before the XML editor has loaded waits for it, writing nothing until then', async ({ page }) => {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/monaco-runtime-[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./');
  await drawn(page);
  await dropOnly(page);
  await page.getByRole('dialog', { name: 'Import a picture' }).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Import a picture' })).toBeHidden();
  const sidebar = page.locator('.sidebar');
  await expect(sidebar).not.toContainText('badge.xbm');
  release();
  await expect(sidebar).toContainText('xbm_1');
  await expect(sidebar).toContainText('images/badge.xbm');
});

test('a window whose script cannot be fetched says so', async ({ page }) => {
  await page.route(/\/assets\/image-import-dialog-[^/]*\.js$/, (route) => route.abort());
  await page.goto('./');
  await drawn(page);
  await dropOnly(page);
  await expect(page.getByRole('alertdialog')).toContainText('The import window could not be loaded');
});

test('a project open from a folder gets the image’s files, and its XML on save', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium opens folders');
  await stubPicker(page);
  await page.goto('./?open=folder');
  await outside(page, filesOf(PROJECT));
  await page.getByRole('button', { name: 'Choose a folder…' }).click();
  await drawn(page);

  await dropPicture(page);
  await expect.poll(async () => Object.keys(await folder(page))).toEqual(
    expect.arrayContaining(['images/badge.xbm', 'images/originals/badge.json', 'images/originals/badge.png']),
  );
  await chooseFrom(page, 'File', 'Save all');
  await expect.poll(async () => (await folder(page))['globals.xml'] ?? '').toContain('src="images/badge.xbm"');

  const added = (await folder(page))['images/badge.xbm'];
  await adjustInverted(page);
  await expect.poll(async () => (await folder(page))['images/badge.xbm']).not.toBe(added);
  await expect.poll(async () => (await folder(page))['images/originals/badge.json']).toContain('"invert": true');
});

test('a project from a zip takes an image, and what is downloaded generates its bytes', async ({ page }) => {
  const out = test.info().outputPath('zip');
  mkdirSync(out, { recursive: true });
  const given = join(out, 'given.zip');
  execFileSync('zip', ['-q', '-r', given, '.', '-x', 'generated/*'], { cwd: PROJECT });
  await page.goto('./?open=zip');
  await page.locator('input[type="file"]').setInputFiles(given);
  await drawn(page);
  await dropPicture(page);
  await adjustInverted(page);

  const started = page.waitForEvent('download');
  await chooseFrom(page, 'File', 'Download .zip with generated code');
  const saved = join(out, 'saved.zip');
  await (await started).saveAs(saved);
  const unpacked = join(out, 'unpacked');
  execFileSync('unzip', ['-q', saved, '-d', unpacked]);
  const root = join(unpacked, readdirSync(unpacked)[0] ?? '');
  expect(statSync(join(root, 'images', 'originals', 'badge.png')).size).toBeGreaterThan(0);
  const image = parseXbm(readFileSync(join(root, 'images', 'badge.xbm'), 'utf8'));
  if ('reason' in image) throw new Error(image.reason);
  expect(image).toMatchObject({ width: 32, height: 16 });
  // Inverted since it was added: black was on the left, so the left now lights.
  expect([...image.bytes.slice(0, 4)]).toEqual([0xff, 0xff, 0, 0]);

  execFileSync(process.execPath, [CLI, 'generate'], { cwd: root });
  const source = readFileSync(join(root, 'generated', 'ui_images.cpp'), 'utf8');
  const bytes = /ui_image_badge\[\][^=]*=\s*\{([^}]*)\}/.exec(source)?.[1]?.match(/0x[0-9a-fA-F]+/g)?.map(Number);
  expect(bytes).toEqual([...image.bytes]);
});
