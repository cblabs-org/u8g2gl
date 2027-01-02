/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/sample-pictures.static.ts
 * Purpose: The "Imported pictures" sample in the static designer: its kept
 *          pictures arrive byte for byte, which a sample's other, text, files
 *          would not prove, and "Adjust image…" works on one of them.
 * Description: The project is read back by downloading it, and unpacked by the
 *              system's `unzip`. The second download, after a reload, shows
 *              that the sample opens afresh with the same bytes.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { chooseFrom } from '../support/menu-bar';
import { openScreen, select } from '../support/scenario-steps';
import { canvasPixels } from '../support/shell';

const IMAGES = join(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), 'test', 'samples', 'pictures', 'project', 'images');

// opened
// The sample, drawn.
async function opened(page: Page): Promise<void> {
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// downloaded
// The project's images folder as "Download .zip with generated code" gives it.
//   name — a folder of the test's own to unpack into
async function downloaded(page: Page, name: string): Promise<string> {
  const out = test.info().outputPath(name);
  mkdirSync(out, { recursive: true });
  const started = page.waitForEvent('download');
  await chooseFrom(page, 'File', 'Download .zip with generated code');
  const saved = join(out, 'saved.zip');
  await (await started).saveAs(saved);
  execFileSync('unzip', ['-q', saved, '-d', join(out, 'unpacked')]);
  return join(out, 'unpacked', readdirSync(join(out, 'unpacked'))[0] ?? '', 'images');
}

// expectKept
// Every kept picture and its settings, and every image, as in the repository.
function expectKept(images: string): void {
  for (const folder of ['.', 'originals']) {
    for (const file of readdirSync(join(IMAGES, folder), { withFileTypes: true })) {
      if (!file.isFile()) continue;
      expect(readFileSync(join(images, folder, file.name)).equals(readFileSync(join(IMAGES, folder, file.name))), `${folder}/${file.name}`).toBe(true);
    }
  }
}

test('the pictures sample keeps its originals, and one is adjusted and saved @cross-browser', async ({ page }) => {
  // --- Step 1: Opened with no Problems, its files as they are in the repository ---
  await page.goto('./?sample=pictures');
  await opened(page);
  await expect(page.locator('.status-item.problems-count')).toHaveText('⛔ 0 ⚠ 0');
  expectKept(await downloaded(page, 'first'));
  await page.reload();
  await opened(page);
  expectKept(await downloaded(page, 'reloaded'));

  // --- Step 2: Adjust image… on the landscape, which opens with what it was made with ---
  await openScreen(page, 'main');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  const before = await canvasPixels(page);
  await select(page, 'landscape_image');
  await page.getByRole('complementary', { name: 'Properties' }).getByRole('button', { name: 'Adjust image…' }).click();
  const window = page.getByRole('dialog', { name: 'Adjust image' });
  await expect(window.getByRole('spinbutton', { name: 'Width', exact: true })).toHaveValue('64');
  await expect(window.getByRole('spinbutton', { name: 'Crop width', exact: true })).toHaveValue('320');
  await expect(window.getByRole('radio', { name: 'Floyd-Steinberg' })).toBeChecked();
  await expect(window.getByRole('checkbox', { name: 'Invert' })).not.toBeChecked();

  // --- Step 3: Another method, saved: the canvas and the file change, the original does not ---
  await window.getByRole('radio', { name: 'Ordered' }).check();
  await window.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(window).toBeHidden();
  await expect.poll(() => canvasPixels(page)).not.toBe(before);
  const images = await downloaded(page, 'adjusted');
  expect(readFileSync(join(images, 'landscape.xbm')).equals(readFileSync(join(IMAGES, 'landscape.xbm')))).toBe(false);
  expect(readFileSync(join(images, 'originals', 'landscape.json'), 'utf8')).toContain('"method": "ordered"');
  expect(readFileSync(join(images, 'originals', 'landscape.png')).equals(readFileSync(join(IMAGES, 'originals', 'landscape.png')))).toBe(true);
});
