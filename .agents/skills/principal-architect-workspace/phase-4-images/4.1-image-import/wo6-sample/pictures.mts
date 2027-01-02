/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: phase-4-images/4.1-image-import/wo6-sample/pictures.mts
 * Purpose: Makes the images of the "Imported pictures" sample
 *          (test/samples/pictures/), each through the designer's own import
 *          window, so that their kept originals and settings are the import's.
 * Description: Draws a logo and a landscape, 320 pixels a side, then drives
 *              `u8g2gl design` on a scratch project in headless Chromium: each
 *              picture is chosen with "Import a picture…" and the smiling face
 *              pasted as C. The files written replace the sample's `images/`.
 *              Needs the built CLI and `npm run build:e2e` in designer/.
 *              Run from anywhere: node pictures.mts
 *
 * Exports: none.
 */

import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { chromium, expect, type Page } from '../../../../../../designer/node_modules/@playwright/test/index.mjs';
import { startDesign } from '../../../../../../designer/e2e/support/design-session.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', '..');
const SAMPLE = join(REPO, 'test', 'samples', 'pictures', 'project');
/** The side of each source picture. */
const SIDE = 320;

// png
// A SIDE-square RGBA PNG of what `pixel` gives for each place.
function png(pixel: (x: number, y: number) => number[]): Buffer {
  const rows = Buffer.alloc((SIDE * 4 + 1) * SIDE);
  for (let y = 0; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1) rows.set(pixel(x, y), y * (SIDE * 4 + 1) + 1 + x * 4);
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIDE, 0);
  header.writeUInt32BE(SIDE, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const grey = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

// A landscape: sky, sun, two hills.
const landscape = png((x, y) => {
  const far = 210 - 90 * Math.exp(-(((x - 85) / 65) ** 2));
  const near = 260 - 75 * Math.exp(-(((x - 235) / 95) ** 2));
  if (y > near) return [30, 26, 34, 255];
  if (y > far) return [grey(95 - (y - far) / 3), grey(85 - (y - far) / 3), grey(110 - (y - far) / 3), 255];
  const d = Math.hypot(x - 210, y - 95);
  const g = 40 + y * 0.68 + (d < 35 ? 255 : 255 * Math.exp(-(d - 35) / 30));
  return [grey(g + 20), grey(g), grey(g - 10), 255];
});

// A dark logo on transparency: a ring and a bolt.
const logo = png((x, y) => {
  const [u, v] = [x * 2, y * 2];
  const d = Math.hypot(u - 320, v - 320);
  const upper = v > 130 && v < 345 && u > 370 - (v - 130) * 0.65 && u < 440 - (v - 130) * 0.45;
  const lower = v >= 300 && v < 510 && u > 270 && u < 430 - (v - 300) * 0.72 && u > 225;
  const bolt = u > 250 - (v - 150) * 0.1 && (upper || lower);
  return (d < 310 && d > 255) || bolt ? [20, 40, 110, 255] : [0, 0, 0, 0];
});

/** U8g2gl's own face, 16x16, each row's left pixel in the highest bit. */
const SMILE =
  '// smile, 16x16px\nconst unsigned char smile [] PROGMEM = {0x07,0xe0,0x18,0x18,0x20,0x04,0x40,0x02,0x44,0x22,0x84,0x21,0x84,0x21,0x80,0x01,' +
  '0x80,0x01,0x90,0x09,0x88,0x11,0x47,0xe2,0x40,0x02,0x20,0x04,0x18,0x18,0x07,0xe0};';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Import a picture' });

// paste
// The smiling face, pasted on the canvas as C.
async function paste(page: Page): Promise<void> {
  await page.locator('.canvas-frame').focus();
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    document.activeElement!.dispatchEvent(event);
  }, SMILE);
  const box = dialog(page);
  await box.getByRole('radio', { name: /highest bit/ }).check();
  await box.getByRole('spinbutton', { name: 'Width', exact: true }).fill('16');
  await box.getByRole('spinbutton', { name: 'Height', exact: true }).fill('16');
  await box.getByRole('textbox', { name: 'Name' }).fill('smile');
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box).toBeHidden();
}

// importPicture
// One picture through the window, from the globals.xml form.
//   side   — the image's width and height
//   method — the radio to choose
async function importPicture(page: Page, file: Buffer, name: string, side: number, method: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.project-form[data-form-file="globals.xml"]').getByRole('button', { name: 'Import a picture…' }).click();
  await (await chooser).setFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: file });
  const box = dialog(page);
  await box.getByRole('spinbutton', { name: 'Width', exact: true }).fill(String(side));
  await expect(box.getByRole('spinbutton', { name: 'Height', exact: true })).toHaveValue(String(side));
  await box.getByRole('radio', { name: method }).check();
  await box.getByRole('textbox', { name: 'Name' }).fill(name);
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box).toBeHidden();
}

// --- A scratch project with the sample's display, and nothing imported ---
const fixture = mkdtempSync(join(tmpdir(), 'u8g2gl-pictures-'));
mkdirSync(join(fixture, 'screens'));
cpSync(join(SAMPLE, 'u8g2gl.xml'), join(fixture, 'u8g2gl.xml'));
writeFileSync(join(fixture, 'globals.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
writeFileSync(join(fixture, 'screens', 'screen_main.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n    <view>\n    </view>\n</screen>\n');

const session = await startDesign({ fixture });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 820 } });
  await page.goto(session.url);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 30_000 });
  await paste(page);
  await page.click('.sidebar .file[data-path="globals.xml"]');
  await importPicture(page, logo, 'logo', 64, 'Threshold');
  await importPicture(page, landscape, 'landscape', 64, 'Floyd-Steinberg');
  for (const [name, method] of [['threshold', 'Threshold'], ['floyd', 'Floyd-Steinberg'], ['atkinson', 'Atkinson'], ['ordered', 'Ordered']] as const) {
    await importPicture(page, landscape, name, 52, method);
  }
  // The smile, and three files for each picture; the .xbm is written last.
  await expect.poll(() => readdirSync(session.file('images/originals')).length).toBe(12);
  await expect.poll(() => readdirSync(session.file('images')).filter((name) => name.endsWith('.xbm')).length).toBe(7);

  rmSync(join(SAMPLE, 'images'), { recursive: true, force: true });
  cpSync(session.file('images'), join(SAMPLE, 'images'), { recursive: true });
  for (const name of readdirSync(join(SAMPLE, 'images'), { recursive: true }) as string[]) {
    const stat = statSync(join(SAMPLE, 'images', name));
    if (stat.isFile()) console.log(`${stat.size}\t${name}`);
  }
} finally {
  await browser.close();
  await session.stop();
  rmSync(fixture, { recursive: true, force: true });
}
