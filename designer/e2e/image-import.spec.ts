/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/image-import.spec.ts
 * Purpose: The import window in each engine: every format the browser decodes,
 *          a turned photo, a moving GIF, a large photo without freezing the
 *          page, the whole of an import by keyboard, pasted arrays, Cancel,
 *          and that what is previewed is what is handed back.
 * Description: The window's own tests open it through the test build's
 *              workspace; the ways in, below them, by a drop, a paste or a
 *              button, then adjusting again and what lands on disk. A drop and
 *              a paste are the browser's events, built in the page with a
 *              `DataTransfer` holding the file. Test pictures are made in code
 *              or by the page's own canvas; none is a file in the tree.
 *
 * Exports: none; Playwright runner tests.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { parseXbm, writeXbm } from '../../cli/src/core/images/index';
import { fingerprint, writeSettings } from '../src/image-import/import-settings';
import type { ImportResult, ImportSource } from '../src/image-import/image-import';
import type { TestHandle } from '../src/test-hooks';
import { PROJECT_FIXTURE, REPO, startDesign, type DesignSession, type StartOptions } from './support/design-session';
import { openMenu } from './support/menu-bar';
import { bufferText, devicePoint, openFile, openShell, selectedNames } from './support/shell';

let session: DesignSession | undefined;
const pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  session = await startDesign();
  pageErrors.length = 0;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openShell(page, session.url);
});
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
  expect(pageErrors).toEqual([]);
});

/** What the window handed back, made plain for the test. */
interface Handed {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number[];
  readonly png?: number[];
  readonly settings?: NonNullable<ImportResult['original']>['settings'];
}

/** A source as a test gives it: files as bytes. */
type Given =
  | { readonly kind: 'picture'; readonly bytes: number[]; readonly fileName?: string }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'adjust'; readonly name: string; readonly png: number[]; readonly settings: Handed['settings'] };

/** Opens the window on a 128 by 64 display; results collect on the page. */
async function openImport(page: Page, given: Given, takenNames: string[] = []): Promise<void> {
  await page.evaluate(
    ({ given, takenNames }) => {
      const view = window as unknown as TestHandle & { handed: Handed[] };
      view.handed = [];
      const source: ImportSource =
        given.kind === 'picture'
          ? { kind: 'picture', file: new Blob([new Uint8Array(given.bytes)]), ...(given.fileName === undefined ? {} : { fileName: given.fileName }) }
          : given.kind === 'text'
            ? given
            : { kind: 'adjust', name: given.name, original: new Uint8Array(given.png), settings: given.settings! };
      view.__u8g2gl.imageImport.open({
        source,
        display: { width: 128, height: 64 },
        takenNames,
        onResult: ({ name, image, original }) =>
          view.handed.push({
            name,
            width: image.width,
            height: image.height,
            bytes: [...image.bytes],
            ...(original === undefined ? {} : { png: [...original.png], settings: original.settings }),
          }),
      });
    },
    { given, takenNames },
  );
  await expect(dialog(page)).toBeVisible();
}

const dialog = (page: Page): Locator => page.getByRole('dialog', { name: /Import a picture|Adjust image/ });
const handed = (page: Page): Promise<Handed[]> => page.evaluate(() => (window as unknown as { handed: Handed[] }).handed);
const number = (page: Page, name: string): Locator => dialog(page).getByRole('spinbutton', { name, exact: true });

/** Waits for Add (or Save), presses it and returns what came back. */
async function add(page: Page, label = 'Add'): Promise<Handed> {
  await dialog(page).getByRole('button', { name: label, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  await expect.poll(async () => (await handed(page)).length).toBe(1);
  return (await handed(page))[0]!;
}

/** The enlarged preview as rows of `#` (lit) and `.` (unlit); any other colour is `?`. */
function previewArt(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-view="enlarged"]');
    if (canvas === null) return [];
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return Array.from({ length: canvas.height }, (_, y) =>
      Array.from({ length: canvas.width }, (_, x) => {
        const colour = data.slice((y * canvas.width + x) * 4, (y * canvas.width + x) * 4 + 4).join();
        return colour === '255,216,79,255' ? '#' : colour === '20,20,20,255' ? '.' : '?';
      }).join(''),
    );
  });
}

/** An image's bytes as the same rows. */
function art({ width, height, bytes }: { width: number; height: number; bytes: number[] }): string[] {
  const stride = Math.ceil(width / 8);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ((bytes[y * stride + (x >> 3)]! >> (x & 7)) & 1 ? '#' : '.')).join(''),
  );
}

/** A picture the page's own canvas writes: black left half, white right, and a clear corner for PNG. */
async function canvasFile(page: Page, type: 'image/png' | 'image/jpeg', width: number, height: number): Promise<number[]> {
  return page.evaluate(
    async ({ type, width, height }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#000';
      context.fillRect(0, 0, width / 2, height);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), type, 0.95));
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { type, width, height },
  );
}

const le16 = (n: number): number[] => [n & 255, (n >> 8) & 255];
const le32 = (n: number): number[] => [...le16(n), ...le16(n >>> 16)];
const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));

/** A 24-bit BMP, black left half and white right. */
function bmpFile(width: number, height: number): number[] {
  const row = (width * 3 + 3) & ~3;
  const pixels = new Array<number>(row * height).fill(0);
  for (let y = 0; y < height; y += 1) for (let x = width / 2; x < width; x += 1) pixels.fill(255, y * row + x * 3, y * row + x * 3 + 3);
  return [...ascii('BM'), ...le32(54 + pixels.length), ...le32(0), ...le32(54), ...le32(40), ...le32(width), ...le32(height), ...le16(1), ...le16(24), ...new Array<number>(24).fill(0), ...pixels];
}

/** A GIF of two greys, black and white; each frame is given as one byte a pixel, 0 or 1. */
function gifFile(width: number, height: number, frames: number[][]): number[] {
  // 9-bit codes with a clear code often enough that the table never grows past them.
  const lzw = (pixels: number[]): number[] => {
    const codes = [256];
    pixels.forEach((pixel, i) => {
      codes.push(pixel);
      if (i % 200 === 199) codes.push(256);
    });
    codes.push(257);
    const out: number[] = [];
    let held = 0;
    let bits = 0;
    for (const code of codes) {
      held |= code << bits;
      bits += 9;
      for (; bits >= 8; bits -= 8, held >>= 8) out.push(held & 255);
    }
    if (bits > 0) out.push(held & 255);
    const blocks: number[] = [];
    for (let at = 0; at < out.length; at += 255) blocks.push(Math.min(255, out.length - at), ...out.slice(at, at + 255));
    return [8, ...blocks, 0];
  };
  const table = [0, 0, 0, 255, 255, 255, ...new Array<number>(254 * 3).fill(0)];
  return [
    ...ascii('GIF89a'), ...le16(width), ...le16(height), 0xf7, 0, 0, ...table,
    ...frames.flatMap((pixels) => [0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, ...le16(width), ...le16(height), 0, ...lzw(pixels)]),
    0x3b,
  ];
}

/** A JPEG with an EXIF block saying how to turn it, and naming a camera. */
function withExif(jpeg: number[], orientation: number): number[] {
  const camera = [...ascii('SecretCamera'), 0];
  // Little-endian TIFF: two entries (Make, Orientation), then the camera's name.
  const tiff = [
    ...ascii('II'), ...le16(42), ...le32(8), ...le16(2),
    ...le16(0x010f), ...le16(2), ...le32(camera.length), ...le32(38),
    ...le16(0x0112), ...le16(3), ...le32(1), ...le16(orientation), 0, 0,
    ...le32(0), ...camera,
  ];
  const body = [...ascii('Exif'), 0, 0, ...tiff];
  return [...jpeg.slice(0, 2), 0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body, ...jpeg.slice(2)];
}

/** Half black, half white: lit on the right, unless inverted. */
const halves = (width: number, height: number, invert: boolean): string[] =>
  new Array<string>(height).fill((invert ? '#' : '.').repeat(width / 2) + (invert ? '.' : '#').repeat(width / 2));

for (const format of ['PNG', 'JPEG', 'BMP', 'GIF'] as const) {
  test(`@cross-browser a ${format} is read, previewed and handed back as previewed`, async ({ page }) => {
    const bytes =
      format === 'PNG'
        ? await canvasFile(page, 'image/png', 32, 16)
        : format === 'JPEG'
          ? await canvasFile(page, 'image/jpeg', 32, 16)
          : format === 'BMP'
            ? bmpFile(32, 16)
            : gifFile(32, 16, [Array.from({ length: 512 }, (_, i) => (i % 32 < 16 ? 0 : 1))]);
    // The name says nothing about the format.
    await openImport(page, { kind: 'picture', bytes, fileName: 'Some Art.dat' });
    await expect(number(page, 'Width')).toHaveValue('32');
    await expect(dialog(page).locator('.ii-cost')).toHaveText('32×16, 64 bytes of flash');
    const invert = await dialog(page).getByRole('checkbox', { name: 'Invert' }).isChecked();
    await expect.poll(() => previewArt(page)).toEqual(halves(32, 16, invert));
    await expect(dialog(page).getByText('This GIF moves')).toBeHidden();
    const shown = await previewArt(page);
    const result = await add(page);
    expect(result.name).toBe('some_art');
    expect(art(result)).toEqual(shown);
    expect(result.settings?.original).toBe('some_art.png');
    expect(result.png?.slice(0, 4)).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
}

test('@cross-browser a turned photo stands up, and the kept copy has no camera details', async ({ page }) => {
  const turned = withExif(await canvasFile(page, 'image/jpeg', 40, 20), 6);
  await openImport(page, { kind: 'picture', bytes: turned, fileName: 'photo.jpg' });
  // Turned a quarter clockwise: 20 across, 40 down, the black half on top.
  await expect(number(page, 'Crop width')).toHaveValue('20');
  await expect(number(page, 'Crop height')).toHaveValue('40');
  const result = await add(page);
  const lit = art(result);
  const invert = result.settings!.settings.invert;
  expect(lit[2]).toBe((invert ? '#' : '.').repeat(result.width));
  expect(lit[result.height - 3]).toBe((invert ? '.' : '#').repeat(result.width));
  expect(Buffer.from(result.png!).includes('SecretCamera')).toBe(false);
  expect(Buffer.from(result.png!).includes('Exif')).toBe(false);
});

test('@cross-browser a moving GIF gives its first frame, and says so', async ({ page }) => {
  const first = Array.from({ length: 512 }, (_, i) => (i % 32 < 16 ? 0 : 1));
  await openImport(page, { kind: 'picture', bytes: gifFile(32, 16, [first, first.map((pixel) => 1 - pixel)]) });
  await expect(dialog(page).getByText('This GIF moves. Only its first frame is used.')).toBeVisible();
  const invert = await dialog(page).getByRole('checkbox', { name: 'Invert' }).isChecked();
  const result = await add(page);
  expect(result.name).toBe('image');
  expect(art(result)).toEqual(halves(32, 16, invert));
});

test('@cross-browser what is not a picture is refused with a reason, as is a browser that alters pixels', async ({ page }) => {
  await openImport(page, { kind: 'picture', bytes: ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'), fileName: 'a.png' });
  await expect(dialog(page).getByRole('alert')).toContainText('SVG');
  await expect(dialog(page).getByRole('button', { name: 'Add' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  // As tracking protection does: one channel of one pixel nudged.
  await page.evaluate(() => {
    const real = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args: Parameters<typeof real>) {
      const data = real.apply(this, args);
      data.data[40] = data.data[40]! ^ 1;
      return data;
    };
  });
  await openImport(page, { kind: 'picture', bytes: bmpFile(32, 16) });
  await expect(dialog(page).getByRole('alert')).toContainText('tracking protection');
  await page.keyboard.press('Escape');
  expect(await handed(page)).toEqual([]);
});

test('@cross-browser Cancel and Escape hand nothing back', async ({ page }) => {
  const bytes = await canvasFile(page, 'image/png', 32, 16);
  await openImport(page, { kind: 'picture', bytes });
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toBeHidden();
  expect(await handed(page)).toEqual([]);
  await openImport(page, { kind: 'picture', bytes });
  await expect(number(page, 'Width')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  expect(await handed(page)).toEqual([]);
});

test('@cross-browser a taken or bad name disables Add', async ({ page }) => {
  await openImport(page, { kind: 'picture', bytes: bmpFile(32, 16), fileName: 'logo.bmp' }, ['logo']);
  const name = dialog(page).getByRole('textbox', { name: 'Name' });
  const button = dialog(page).getByRole('button', { name: 'Add' });
  await expect(name).toHaveValue('logo_2');
  await name.fill('logo');
  await expect(dialog(page).getByText('There is already an image called logo.')).toBeVisible();
  await expect(button).toBeDisabled();
  await name.fill('Logo');
  await expect(button).toBeDisabled();
  await name.fill('mark');
  await expect(button).toBeEnabled();
});

/** Tabs until a control has the keyboard. */
async function tabTo(page: Page, control: Locator): Promise<void> {
  for (let presses = 0; presses < 40; presses += 1) {
    if (await control.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(control).toBeFocused();
}

/** Tabs to a text or number field and types over what it holds. */
async function typeInto(page: Page, field: Locator, text: string): Promise<void> {
  await tabTo(page, field);
  await field.selectText();
  await page.keyboard.type(text);
}

test('@cross-browser a whole import by keyboard, and adjusting it gives the identical image', async ({ page }) => {
  // A picture with shades and half-transparent pixels, drawn by the page.
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 120;
    const context = canvas.getContext('2d')!;
    const shade = context.createLinearGradient(0, 0, 200, 120);
    shade.addColorStop(0, '#102040');
    shade.addColorStop(1, '#f0e0a0');
    context.fillStyle = shade;
    context.fillRect(20, 10, 170, 100);
    context.fillStyle = 'rgba(200, 30, 60, 0.4)';
    context.beginPath();
    context.arc(100, 60, 50, 0, 7);
    context.fill();
    const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  await openImport(page, { kind: 'picture', bytes, fileName: 'sunset.png' });
  const box = dialog(page);
  await expect(number(page, 'Width')).toBeFocused();

  await typeInto(page, number(page, 'Left'), '15');
  await typeInto(page, number(page, 'Top'), '5');
  await typeInto(page, number(page, 'Crop width'), '160');
  await typeInto(page, number(page, 'Crop height'), '100');
  await typeInto(page, number(page, 'Width'), '48');
  await expect(number(page, 'Height')).toHaveValue('30');
  await tabTo(page, box.getByRole('radio', { name: 'Atkinson' }));
  await page.keyboard.press('Space');
  await tabTo(page, box.getByRole('slider', { name: 'Brightness' }));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await tabTo(page, box.getByRole('slider', { name: 'Contrast' }));
  await page.keyboard.press('ArrowLeft');
  await tabTo(page, box.getByRole('slider', { name: 'Threshold' }));
  await page.keyboard.press('ArrowLeft');
  await tabTo(page, box.getByRole('checkbox', { name: 'Invert' }));
  await page.keyboard.press('Space');
  await typeInto(page, box.getByRole('textbox', { name: 'Name' }), 'dusk');
  await expect(box.locator('.ii-cost')).toHaveText('48×30, 180 bytes of flash');
  await expect(box.locator('[aria-live="polite"]')).toHaveText('48×30, 180 bytes of flash');
  const shown = await previewArt(page);
  await tabTo(page, box.getByRole('button', { name: 'Add' }));
  await page.keyboard.press('Enter');
  await expect(box).toBeHidden();
  await expect.poll(async () => (await handed(page)).length).toBe(1);
  const made = (await handed(page))[0]!;
  expect(made.name).toBe('dusk');
  expect(made.settings!.settings).toMatchObject({ crop: { x: 15, y: 5, width: 160, height: 100 }, width: 48, height: 30, method: 'atkinson', brightness: 2, contrast: -1 });
  // The preview settles a frame after the last control, which `shown` was read after.
  expect(art(made)).toEqual(shown);

  // --- Adjusting, from what was kept ---
  await openImport(page, { kind: 'adjust', name: 'dusk', png: made.png!, settings: made.settings }, ['dusk']);
  await expect(page.getByRole('dialog', { name: 'Adjust image' })).toBeVisible();
  await expect(box.getByRole('textbox', { name: 'Name' })).not.toBeEditable();
  await expect.poll(() => previewArt(page)).toEqual(shown);
  const again = await add(page, 'Save');
  expect(again).toEqual(made);
});

test('@cross-browser the crop box is dragged and resized, Reset puts it back, and not keeping gives no original', async ({ page }) => {
  await openImport(page, { kind: 'picture', bytes: await canvasFile(page, 'image/png', 340, 200) });
  const drag = async (from: Locator, dx: number, dy: number): Promise<void> => {
    const bounds = (await from.boundingBox())!;
    const [x, y] = [bounds.x + bounds.width / 2, bounds.y + bounds.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  // The picture is 340 wide, as is the room for it: one screen pixel is one of its own.
  await drag(dialog(page).locator('[data-handle="se"]'), -140, -50);
  await expect(number(page, 'Crop width')).toHaveValue('200');
  await expect(number(page, 'Crop height')).toHaveValue('150');
  await drag(dialog(page).locator('.ii-box'), 30, 20);
  await expect(number(page, 'Left')).toHaveValue('30');
  await expect(number(page, 'Top')).toHaveValue('20');
  await dialog(page).getByRole('button', { name: 'Reset' }).click();
  await expect(number(page, 'Crop width')).toHaveValue('340');
  await dialog(page).getByRole('checkbox', { name: /Keep the original/ }).uncheck();
  const result = await add(page);
  expect(result.png).toBeUndefined();
});

/** A 10 by 9 drawing: its pixel at (x, y). */
const lit = (x: number, y: number): number => (x === y || x === 9 || (y === 8 && x < 3) ? 1 : 0);

/** The drawing as a C array in one layout. */
function cArray(name: string, layout: 'row-lsb' | 'row-msb' | 'column-lsb'): string {
  const bytes: number[] = [];
  if (layout === 'column-lsb') {
    for (let page = 0; page < 2; page += 1) {
      for (let x = 0; x < 10; x += 1) {
        let byte = 0;
        for (let bit = 0; bit < 8 && page * 8 + bit < 9; bit += 1) byte |= lit(x, page * 8 + bit) << bit;
        bytes.push(byte);
      }
    }
  } else {
    for (let y = 0; y < 9; y += 1) {
      for (let left = 0; left < 10; left += 8) {
        let byte = 0;
        for (let bit = 0; bit < 8 && left + bit < 10; bit += 1) byte |= lit(left + bit, y) << (layout === 'row-lsb' ? bit : 7 - bit);
        bytes.push(byte);
      }
    }
  }
  return `#define ${name}_width 10\n#define ${name}_height 9\nstatic const unsigned char ${name}_bits[] PROGMEM = { ${bytes.join(', ')} };\n`;
}

test('@cross-browser a pasted array is read in each layout, chosen from several', async ({ page }) => {
  const text = `const uint16_t table[] = { 1, 2 };\n${cArray('aa', 'row-lsb')}${cArray('bb', 'row-msb')}${cArray('cc', 'column-lsb')}`;
  const wanted = Array.from({ length: 9 }, (_, y) => Array.from({ length: 10 }, (_, x) => (lit(x, y) ? '#' : '.')).join(''));
  for (const [name, layout] of [['aa', /XBM/], ['bb', /highest bit/], ['cc', /Columns/]] as const) {
    await openImport(page, { kind: 'text', text });
    const box = dialog(page);
    await expect(box.getByRole('slider')).toHaveCount(0);
    await expect(box.getByRole('checkbox', { name: /Keep/ })).toHaveCount(0);
    await box.getByRole('radio', { name: new RegExp(`^${name}_bits`) }).check();
    await box.getByRole('radio', { name: layout }).check();
    await expect(number(page, 'Width')).toHaveValue('10');
    await expect.poll(() => previewArt(page)).toEqual(wanted);
    const result = await add(page);
    expect(result.name).toBe(name);
    expect(art(result)).toEqual(wanted);
    expect(result.png).toBeUndefined();
  }
  // An unusable array, and one too short for the size asked, show why and cannot be added.
  await openImport(page, { kind: 'text', text });
  await dialog(page).getByRole('radio', { name: /^table/ }).check();
  await expect(dialog(page).getByRole('alert')).toContainText('wider than a byte');
  await expect(dialog(page).getByRole('button', { name: 'Add' })).toBeDisabled();
  await dialog(page).getByRole('radio', { name: /^aa_bits/ }).check();
  await number(page, 'Height').fill('20');
  await expect(dialog(page).getByRole('alert')).toContainText('needs 40 bytes');
  await page.keyboard.press('Escape');
});

/** The longest the page was blocked since the last call, by a timer that cannot run while it is. */
async function startHeartbeat(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const view = window as unknown as { longest: number; last: number };
    view.longest = 0;
    view.last = performance.now();
    const beat = (): void => {
      const now = performance.now();
      view.longest = Math.max(view.longest, now - view.last);
      view.last = now;
      setTimeout(beat, 0);
    };
    beat();
  });
  return () =>
    page.evaluate(() => {
      const view = window as unknown as { longest: number };
      const longest = Math.round(view.longest);
      view.longest = 0;
      return longest;
    });
}

test('@cross-browser a 4000 by 3000 photo does not freeze the page', async ({ page, browserName }, testInfo) => {
  // Made in the page and left there: shades and grain, as a photo has.
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d')!;
    const sky = context.createLinearGradient(0, 0, 0, 3000);
    sky.addColorStop(0, '#203a70');
    sky.addColorStop(1, '#e8c890');
    context.fillStyle = sky;
    context.fillRect(0, 0, 4000, 3000);
    for (let i = 0; i < 6000; i += 1) {
      context.fillStyle = `hsl(${(i * 47) % 360} 40% ${20 + (i % 60)}%)`;
      context.fillRect((i * 977) % 4000, 1500 + ((i * 613) % 1500), 30, 30);
    }
    const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), 'image/jpeg', 0.9));
    canvas.width = 0;
    (window as unknown as { photo: Blob }).photo = blob;
  });
  await page.waitForTimeout(1000);
  const longest = await startHeartbeat(page);
  await page.waitForTimeout(500);
  const idle = await longest();
  const started = Date.now();
  await page.evaluate(() => {
    const view = window as unknown as TestHandle & { photo: Blob; handed: unknown[] };
    view.handed = [];
    view.__u8g2gl.imageImport.open({
      source: { kind: 'picture', file: view.photo, fileName: 'holiday.jpg' },
      display: { width: 128, height: 64 },
      takenNames: [],
      onResult: (result) => view.handed.push(result.name),
    });
  });
  // Waited for by a cheap selector: a role query walks the whole designer on the
  // page's own thread, and would be measured as the window's blocking.
  await page.waitForFunction(() => document.querySelector('.image-import button.primary:not(:disabled)') !== null, undefined, { timeout: 60_000 });
  const reading = await longest();
  const took = Date.now() - started;
  await expect(number(page, 'Crop width')).toHaveValue('1024');
  await expect(number(page, 'Crop height')).toHaveValue('768');
  await expect(number(page, 'Width')).toHaveValue('85');

  // Using it: sliders, size, each method.
  await dialog(page).getByRole('slider', { name: 'Brightness' }).focus();
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowRight');
  await number(page, 'Width').fill('256');
  for (const method of ['Threshold', 'Atkinson', 'Ordered', 'Floyd-Steinberg']) {
    await dialog(page).getByRole('radio', { name: method }).check();
    await page.waitForTimeout(100);
  }
  const using = await longest();
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect.poll(async () => (await handed(page)).length, { timeout: 30_000 }).toBe(1);
  const adding = await longest();
  const line = `${browserName}: longest block (ms) idle ${idle}, reading ${reading}, using ${using}, adding ${adding}; ready after ${took} ms`;
  testInfo.annotations.push({ type: 'blocking', description: line });
  console.log(line);
  // "About 100 ms", with room for a loaded machine.
  expect(reading).toBeLessThan(200);
  expect(using).toBeLessThan(150);
  expect(adding).toBeLessThan(150);
});

test('@cross-browser the window fits 1024 by 700 without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  for (const given of [
    { kind: 'picture', bytes: bmpFile(32, 32), fileName: 'a.bmp' },
    { kind: 'text', text: cArray('aa', 'row-lsb') + cArray('bb', 'row-msb') },
  ] as const) {
    await openImport(page, given);
    await expect(dialog(page).getByRole('button', { name: 'Add' })).toBeVisible();
    const overflow = (): Promise<number[]> =>
      page.evaluate(() => {
        const box = document.querySelector<HTMLElement>('.image-import')!;
        const root = document.documentElement;
        return [box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth, root.scrollHeight - root.clientHeight, root.scrollWidth - root.clientWidth];
      });
    // Polled: the designer behind takes a moment to lay itself out at the new size.
    await expect.poll(overflow).toEqual([0, 0, 0, 0]);
    await page.keyboard.press('Escape');
  }
});

// --- The ways in -------------------------------------------------------------

const OTHER = 'screens/screen_other.xml';
const THIRD = 'screens/screen_third.xml';
const BADGE = 'widgets/badge/badge.xml';
const screen = (name: string, elements = ''): string => `<screen name="${name}">\n  <view>\n${elements}  </view>\n</screen>\n`;
/** The fixture's own globals.xml, which its screen needs to generate. */
const FIXTURE_GLOBALS = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8');
const GLOBALS = '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n    <subjects>\n        <int name="box_fill" value="8" />\n    </subjects>\n</globals>\n';

/** A project of its own, with an empty second screen, in place of the one the other tests use. */
async function restart(page: Page, options: StartOptions = {}): Promise<DesignSession> {
  // Left first, so that nothing it is still loading is cut off by the old server going.
  await page.goto('about:blank');
  await session?.stop();
  session = await startDesign({ ...options, files: { [OTHER]: screen('other'), ...options.files } });
  await openShell(page, session.url);
  return session;
}

/** Shows a screen on the canvas and waits for it to be drawn. */
async function showScreen(page: Page, file = OTHER): Promise<void> {
  await openFile(page, file);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.canvasFile.get())).toBe(file);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
}

interface Dropped {
  readonly name: string;
  readonly bytes: number[];
}

/** Drops files on a device pixel of the display, or on the page's body. */
async function drop(page: Page, files: Dropped[], at: { x: number; y: number } | 'body'): Promise<boolean> {
  const point = at === 'body' ? { x: 5, y: 5 } : await devicePoint(page, at.x, at.y);
  return page.evaluate(
    ({ files, point, body }) => {
      const data = new DataTransfer();
      for (const file of files) data.items.add(new File([new Uint8Array(file.bytes)], file.name));
      const target = body ? document.body : document.querySelector('.canvas-frame canvas.overlay')!;
      const given = { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: data };
      target.dispatchEvent(new DragEvent('dragover', given));
      // False when something took it: the browser then opens nothing.
      return !target.dispatchEvent(new DragEvent('drop', given));
    },
    { files, point, body: at === 'body' },
  );
}

/** Pastes on the canvas, with a picture, a text or both on the clipboard. */
async function paste(page: Page, { picture, text }: { picture?: number[]; text?: string }): Promise<void> {
  await page.locator('.canvas-frame').focus();
  await page.evaluate(
    ({ picture, text }) => {
      const data = new DataTransfer();
      if (picture !== undefined) data.items.add(new File([new Uint8Array(picture)], 'image.png', { type: 'image/png' }));
      if (text !== undefined) data.setData('text/plain', text);
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      // Given to the event by hand: Firefox does not take it from the constructor.
      Object.defineProperty(event, 'clipboardData', { value: data });
      document.activeElement!.dispatchEvent(event);
    },
    { picture, text },
  );
}

const textOf = (page: Page, file: string): Promise<string> =>
  page.evaluate((file) => (window as unknown as TestHandle).__u8g2gl.documents.textOf(file) ?? '', file);
const undo = (page: Page, file: string): Promise<void> =>
  page.evaluate((file) => void (window as unknown as TestHandle).__u8g2gl.documents.modelOf(file)?.undo(), file);
const note = (page: Page): Locator => page.locator('.canvas-note');
const question = (page: Page): Locator => page.getByRole('alertdialog');
const globalsForm = (page: Page): Locator => page.locator('.project-form[data-form-file="globals.xml"]');
const panel = (page: Page): Locator => page.locator('.property-panel');

/** Presses Add in the window and waits for it to close. */
async function press(page: Page, label = 'Add'): Promise<void> {
  await dialog(page).getByRole('button', { name: label, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

/** Chooses a file through an "Import a picture…" button. */
async function pick(page: Page, within: Locator, name: string, bytes: number[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await within.getByRole('button', { name: 'Import a picture…' }).click();
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: Buffer.from(bytes) });
}

/** An `.xbm` file's image. */
function xbm(path: string): { width: number; height: number; bytes: number[] } {
  const parsed = parseXbm(readFileSync(session!.file(path), 'utf8'));
  if ('reason' in parsed) throw new Error(`${path}: ${parsed.reason}`);
  return { width: parsed.width, height: parsed.height, bytes: [...parsed.bytes] };
}

/** The bytes the generated C++ holds for an image. */
function generated(name: string): number[] {
  execFileSync(process.execPath, [join(REPO, 'cli', 'dist', 'node', 'cli.js'), 'generate'], { cwd: session!.project });
  const folder = session!.file('generated');
  const source = readdirSync(folder)
    .filter((file) => file.endsWith('.cpp'))
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join('\n');
  const list = new RegExp(`ui_image_${name}\\[\\][^=]*=\\s*\\{([^}]*)\\}`).exec(source)?.[1];
  return (list ?? '').match(/0x[0-9a-fA-F]+/g)?.map(Number) ?? [];
}

test('a picture dropped on the display opens the window and lands as an image and an element, one undo step each @cross-browser', async ({ page }) => {
  await restart(page);
  await showScreen(page);
  const before = await textOf(page, OTHER);
  const globals = await textOf(page, 'globals.xml');
  const picture = await canvasFile(page, 'image/png', 48, 24);
  expect(await drop(page, [{ name: 'Logo.png', bytes: picture }], { x: 40, y: 10 })).toBe(true);
  await expect(dialog(page)).toBeVisible();
  await expect.poll(async () => (await previewArt(page))[0]).toMatch(/^[#.]{48}$/);
  const previewed = await previewArt(page);
  expect(existsSync(session!.file('images'))).toBe(false);
  await press(page);

  await expect.poll(() => textOf(page, OTHER)).toContain('<u8g2gl_xbm name="xbm_1" x="40" y="10" width="48" height="24" src="logo" />');
  expect(await textOf(page, 'globals.xml')).toContain('<xbm name="logo" src="images/logo.xbm" />');
  expect(await selectedNames(page)).toEqual({ file: OTHER, names: ['xbm_1'] });
  expect(art(xbm('images/logo.xbm'))).toEqual(previewed);
  expect(JSON.parse(session!.read('images/originals/logo.json'))).toMatchObject({ original: 'logo.png', width: 48, height: 24 });
  expect(existsSync(session!.file('images/originals/logo.png'))).toBe(true);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.screenshot({ path: test.info().outputPath('added.png') });

  // The C++ holds the previewed bytes.
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.saveAll());
  expect(generated('logo')).toEqual(xbm('images/logo.xbm').bytes);

  await undo(page, OTHER);
  expect(await textOf(page, OTHER)).toBe(before);
  await undo(page, 'globals.xml');
  expect(await textOf(page, 'globals.xml')).toBe(globals);
  expect(existsSync(session!.file('images/logo.xbm'))).toBe(true);
});

test('pasting: a picture lands in the middle, XML beats a picture, a picture beats other text, and a C array opens the window @cross-browser', async ({ page }) => {
  await restart(page);
  await showScreen(page);
  const picture = await canvasFile(page, 'image/png', 48, 24);

  await paste(page, { picture, text: 'some words' });
  await expect(dialog(page)).toBeVisible();
  await press(page);
  // A 256 by 64 display: the middle.
  await expect.poll(() => textOf(page, OTHER)).toContain('x="104" y="20" width="48" height="24" src="image"');

  await paste(page, { picture, text: '<u8g2gl_box name="far" x="1" y="1" width="4" height="4" />' });
  await expect.poll(() => textOf(page, OTHER)).toContain('name="far"');
  await expect(dialog(page)).toHaveCount(0);

  await paste(page, { text: 'static const unsigned char arrow_bits[] = { 0x01, 0x03, 0x07, 0x0f, 0x1f, 0x3f, 0x7f, 0xff };' });
  await expect(dialog(page).getByRole('radio', { name: /XBM/ })).toBeChecked();
  await press(page);
  await expect.poll(() => textOf(page, 'globals.xml')).toContain('<xbm name="arrow" src="images/arrow.xbm" />');
  expect(xbm('images/arrow.xbm').bytes).toEqual([1, 3, 7, 15, 31, 63, 127, 255]);
  expect(await textOf(page, OTHER)).toContain('src="arrow"');
  // A pasted array keeps no original.
  expect(existsSync(session!.file('images/originals/arrow.json'))).toBe(false);
});

test('files dropped: several take the first picture, others say what can be dropped, and none leaves the page @cross-browser', async ({ page }) => {
  await restart(page);
  await showScreen(page);
  const url = page.url();
  const text = { name: 'notes.txt', bytes: ascii('hello') };
  const picture = { name: 'first.png', bytes: await canvasFile(page, 'image/png', 16, 8) };

  expect(await drop(page, [text], { x: 10, y: 10 })).toBe(true);
  await expect(question(page)).toContainText('A PNG, JPEG, BMP or GIF picture can be dropped on the display.');
  await page.keyboard.press('Escape');
  expect(await drop(page, [picture], 'body')).toBe(true);
  await expect(question(page)).toContainText('can be dropped on the display');
  await question(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toHaveCount(0);

  await drop(page, [text, picture, { ...picture, name: 'second.png' }], { x: 10, y: 10 });
  await expect(dialog(page)).toContainText('3 files were dropped. Only the first picture, first.png, is used.');
  // Over the window too.
  expect(await drop(page, [picture], 'body')).toBe(true);
  await page.keyboard.press('Escape');
  expect(page.url()).toBe(url);
  expect(existsSync(session!.file('images'))).toBe(false);
});

test('where the canvas would refuse an insert, a drop and a paste refuse before the window opens @cross-browser', async ({ page }) => {
  await restart(page);
  await showScreen(page);
  const picture = await canvasFile(page, 'image/png', 16, 8);
  await page.evaluate(
    (file) => (window as unknown as TestHandle).__u8g2gl.documents.replaceText(file, '<screen name="other">\n  <view>\n'),
    OTHER,
  );
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.canvasEditing.get())).toBe(false);
  await drop(page, [{ name: 'a.png', bytes: picture }], { x: 4, y: 4 });
  await expect(note(page)).toContainText('Not added: Canvas editing is off');
  await paste(page, { picture });
  await expect(note(page)).toContainText('Not pasted: Canvas editing is off');
  await expect(dialog(page)).toHaveCount(0);
  expect(existsSync(session!.file('images'))).toBe(false);
});

test('a widget’s view takes a dropped picture as a screen does @cross-browser', async ({ page }) => {
  await restart(page, { files: { [BADGE]: '<widget name="badge" extends="u8g2gl_obj">\n  <api />\n  <view>\n  </view>\n</widget>\n' } });
  await openFile(page, BADGE);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.canvasFile.get())).toBe(BADGE);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await drop(page, [{ name: 'dot.png', bytes: await canvasFile(page, 'image/png', 8, 8) }], { x: 2, y: 2 });
  await expect(dialog(page)).toBeVisible();
  await press(page);
  await expect.poll(() => textOf(page, BADGE)).toContain('src="dot"');
});

test('the globals.xml form declares only, makes the file when there is none, and never replaces a file @cross-browser', async ({ page }) => {
  await restart(page, { remove: ['globals.xml'], files: { 'images/logo.xbm': '// mine\n' } });
  // A missing globals.xml has its form, and no editor yet.
  await page.click('.sidebar .file[data-path="globals.xml"]');
  await pick(page, globalsForm(page), 'logo.png', await canvasFile(page, 'image/png', 16, 8));
  await expect(dialog(page)).toBeVisible();
  await press(page);
  // The declared name is free though its file name is not.
  await expect.poll(() => textOf(page, 'globals.xml')).toContain('<xbm name="logo" src="images/logo_2.xbm" />');
  expect(session!.read('images/logo.xbm')).toBe('// mine\n');
  expect(JSON.parse(session!.read('images/originals/logo_2.json'))).toMatchObject({ original: 'logo_2.png' });
  expect(await textOf(page, OTHER)).toBe(screen('other'));
  await expect(globalsForm(page).getByRole('button', { name: 'Adjust image…' })).toBeVisible({ timeout: 10_000 });
});

test('the panel’s image field imports a picture, sets the field and brings its size @cross-browser', async ({ page }) => {
  await restart(page, {
    files: {
      'globals.xml': GLOBALS,
      [OTHER]: screen('other', '    <u8g2gl_xbm name="pic" x="0" y="0" width="4" height="4" src="" />\n'),
    },
  });
  await showScreen(page);
  await page.evaluate((file) => (window as unknown as TestHandle).__u8g2gl.selection.select(file, ['pic'], 'tree'), OTHER);
  await pick(page, panel(page).locator('[data-field="src"]'), 'wave.png', await canvasFile(page, 'image/png', 32, 16));
  await press(page);
  await expect.poll(() => textOf(page, OTHER)).toContain('width="32" height="16" src="wave"');
  await expect(panel(page).getByRole('button', { name: 'Adjust image…' })).toBeVisible();
});

test('a write that fails leaves the XML as it was, and says which files were written @cross-browser', async ({ page }) => {
  await restart(page, { files: { 'globals.xml': GLOBALS } });
  await showScreen(page);
  // A folder where the settings file goes: the picture is written, the settings are not.
  mkdirSync(session!.file('images/originals/logo.json'), { recursive: true });
  await drop(page, [{ name: 'logo.png', bytes: await canvasFile(page, 'image/png', 16, 8) }], { x: 0, y: 0 });
  await press(page);
  await expect(question(page)).toContainText('images/originals/logo.json could not be written');
  await expect(question(page)).toContainText('still there: images/originals/logo.png.');
  expect(await textOf(page, 'globals.xml')).toBe(GLOBALS);
  expect(await textOf(page, OTHER)).toBe(screen('other'));
  expect(existsSync(session!.file('images/logo.xbm'))).toBe(false);
});

// --- Adjusting again ---------------------------------------------------------

// chunk, whitePng
// A valid grayscale PNG of a size, all white.
function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
function whitePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.alloc((width + 1) * height, 0xff);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const LOGO = { width: 16, height: 8, bytes: new Array<number>(16).fill(0xff) };
const SETTINGS = writeSettings({
  original: 'logo.png',
  fingerprint: fingerprint(LOGO),
  settings: { crop: { x: 0, y: 0, width: 16, height: 8 }, width: 16, height: 8, brightness: 0, contrast: 0, threshold: 128, method: 'threshold', invert: false },
});
const WITH_LOGO = FIXTURE_GLOBALS.replace('</globals>', '    <images>\n        <xbm name="logo" src="images/logo.xbm" />\n    </images>\n</globals>');
const element = (name: string, extra = 'width="16" height="8"'): string => `    <u8g2gl_xbm name="${name}" x="0" y="0" ${extra} src="logo" />\n`;
const badge = (inner: string): string => `<widget name="badge" extends="u8g2gl_obj">\n  <api />\n  <view>\n${inner}  </view>\n</widget>\n`;

/** A project with one imported image, used in two screens and a widget's template. */
async function withLogo(page: Page, files: Record<string, string> = {}): Promise<void> {
  await restart(page, {
    files: {
      'globals.xml': WITH_LOGO,
      [OTHER]: screen('other', element('one')),
      [THIRD]: screen('third', element('two')),
      [BADGE]: badge(element('three')),
      'images/logo.xbm': writeXbm('logo', LOGO),
      'images/originals/logo.json': SETTINGS,
      ...files,
    },
  });
  mkdirSync(session!.file('images/originals'), { recursive: true });
  writeFileSync(session!.file('images/originals/logo.png'), whitePng(16, 8));
}

const adjustButton = (page: Page): Locator => globalsForm(page).getByRole('button', { name: 'Adjust image…' });

async function openAdjust(page: Page): Promise<void> {
  await openFile(page, 'globals.xml');
  await adjustButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Adjust image' })).toBeVisible();
  await expect(number(page, 'Width')).toBeVisible();
  await expect(dialog(page).getByRole('checkbox', { name: /Keep the original/ })).toHaveCount(0);
}

async function setWidth(page: Page, width: number): Promise<void> {
  await number(page, 'Width').fill(String(width));
  await number(page, 'Width').press('Tab');
}

test('adjusting a changed size lists the elements, then changes two screens and a widget, one undo step each @cross-browser', async ({ page }) => {
  await withLogo(page);
  await openAdjust(page);
  await setWidth(page, 32);
  await press(page, 'Save');
  await expect(question(page)).toContainText('The image will be 32×16. Save these files to match the image.');
  await expect(question(page).locator('li')).toHaveText([`${OTHER}: one`, `${THIRD}: two`, `${BADGE}: three`]);
  await page.screenshot({ path: test.info().outputPath('size-list.png') });
  // Nothing is written until it is confirmed.
  expect(xbm('images/logo.xbm').width).toBe(16);
  await question(page).getByRole('button', { name: 'Change them' }).click();

  for (const file of [OTHER, THIRD, BADGE]) await expect.poll(() => textOf(page, file)).toContain('width="32" height="16"');
  expect(xbm('images/logo.xbm')).toMatchObject({ width: 32, height: 16 });
  expect(JSON.parse(session!.read('images/originals/logo.json'))).toMatchObject({ width: 32, height: 16 });
  // The XML is unsaved, like any edit.
  expect(session!.read(OTHER)).toContain('width="16"');
  for (const file of [OTHER, THIRD, BADGE]) {
    await undo(page, file);
    expect(await textOf(page, file)).toContain('width="16" height="8"');
  }
});

test('an image adjusted at the same size asks nothing and changes no XML @cross-browser', async ({ page }) => {
  await withLogo(page);
  await openAdjust(page);
  await dialog(page).getByRole('checkbox', { name: 'Invert' }).check();
  await press(page, 'Save');
  await expect.poll(() => xbm('images/logo.xbm').bytes).toEqual(new Array<number>(16).fill(0));
  await expect(question(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.dirty.get().size)).toBe(0);
  expect(generated('logo')).toEqual(xbm('images/logo.xbm').bytes);
});

test('a size that cannot be written, or an image from a prop, stops the change with nothing written @cross-browser', async ({ page }) => {
  const consts = WITH_LOGO.replace('    <images>', '    <consts>\n        <int name="w" value="16" />\n    </consts>\n    <images>');
  for (const [files, reason] of [
    [{ [THIRD]: screen('third', element('two', 'width="#w" height="8"')), 'globals.xml': consts }, `'two' in ${THIRD} cannot change size: its width, “#w”, comes from a constant.`],
    [{ [THIRD]: screen('third', element('two', 'width="16" height="8" bind_height="box_fill"')) }, 'its height is bound to a subject'],
    [
      {
        [BADGE]: '<widget name="badge" extends="u8g2gl_obj">\n  <api>\n    <prop name="icon" type="image" default="logo" />\n  </api>\n  <view>\n    <u8g2gl_xbm name="inner" x="0" y="0" width="16" height="8" src="$icon" />\n  </view>\n</widget>\n',
      },
      `'inner' in ${BADGE} takes the image from the badge prop 'icon'`,
    ],
  ] as const) {
    await withLogo(page, files);
    await openAdjust(page);
    await setWidth(page, 32);
    await press(page, 'Save');
    await expect(question(page)).toContainText(reason);
    await expect(question(page)).toContainText('Nothing was written.');
    expect(xbm('images/logo.xbm').width).toBe(16);
    expect(session!.read('images/originals/logo.json')).toBe(SETTINGS);
    expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.documents.dirty.get().size)).toBe(0);
  }
});

test('an image changed by hand is replaced only when asked, and one changed meanwhile not at all @cross-browser', async ({ page }) => {
  const mine = writeXbm('logo', { ...LOGO, bytes: new Array<number>(16).fill(0x0f) });
  await withLogo(page, { 'images/logo.xbm': mine });
  await openAdjust(page);
  await press(page, 'Save');
  await expect(question(page)).toContainText('images/logo.xbm has been changed since it was imported');
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  expect(session!.read('images/logo.xbm')).toBe(mine);

  await adjustButton(page).click();
  await expect(number(page, 'Width')).toBeVisible();
  await press(page, 'Save');
  await question(page).getByRole('button', { name: 'Replace it' }).click();
  await expect.poll(() => xbm('images/logo.xbm').bytes).toEqual(LOGO.bytes);

  await adjustButton(page).click();
  await expect(number(page, 'Width')).toBeVisible();
  session!.write('images/logo.xbm', mine);
  await press(page, 'Save');
  await expect(question(page)).toContainText('images/logo.xbm was changed while the window was open, so nothing was written.');
  expect(session!.read('images/logo.xbm')).toBe(mine);
});

test('Adjust image… shows only with settings, and a damaged one or a missing original says why @cross-browser', async ({ page }) => {
  await withLogo(page, { 'images/originals/logo.json': '{' });
  await openFile(page, 'globals.xml');
  await adjustButton(page).click();
  await expect(question(page)).toContainText('the settings file is damaged: it is not JSON');

  await restart(page, { files: { 'globals.xml': WITH_LOGO, 'images/logo.xbm': writeXbm('logo', LOGO), 'images/originals/logo.json': SETTINGS } });
  await openFile(page, 'globals.xml');
  await adjustButton(page).click();
  await expect(question(page)).toContainText('The kept copy of the picture, images/originals/logo.png, could not be read');

  await restart(page, { files: { 'globals.xml': WITH_LOGO, 'images/logo.xbm': writeXbm('logo', LOGO) } });
  await openFile(page, 'globals.xml');
  await expect(globalsForm(page).locator('[data-asset="logo"]')).toBeVisible();
  await expect(adjustButton(page)).toHaveCount(0);
});

// --- Undoing a size change ---------------------------------------------------

const SETTINGS_FILE = 'images/originals/logo.json';
const LOGO_FILE = writeXbm('logo', LOGO);
const USES = [OTHER, THIRD, BADGE];

/** Widens the image through the window, confirming the list. */
async function resize(page: Page, width: number): Promise<void> {
  const was = xbm('images/logo.xbm').width;
  await openAdjust(page);
  await setWidth(page, width);
  await press(page, 'Save');
  if (was !== width) await question(page).getByRole('button', { name: 'Change them' }).click();
  await expect.poll(() => textOf(page, OTHER)).toContain(`width="${width}"`);
}

const problems = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().map((row) => row.code));

/**
 * The image, its settings and all three documents agree on a width (with the
 * height half of it), and Problems is empty. At the first width, both files
 * are the ones the project began with.
 */
async function expectSize(page: Page, width: number): Promise<void> {
  const size = `width="${width}" height="${width / 2}"`;
  await expect
    .poll(async () => ({
      xbm: xbm('images/logo.xbm').width,
      settings: (JSON.parse(session!.read(SETTINGS_FILE)) as { width: number }).width,
      documents: await Promise.all(USES.map(async (file) => (await textOf(page, file)).includes(size))),
      problems: await problems(page),
    }))
    .toEqual({ xbm: width, settings: width, documents: [true, true, true], problems: [] });
  if (width !== 16) return;
  expect(session!.read('images/logo.xbm')).toBe(LOGO_FILE);
  expect(session!.read(SETTINGS_FILE)).toBe(SETTINGS);
}

/** Undo's or redo's keys, as the page's browser says it is: the editor reads the user agent, not the host. */
async function historyKeys(page: Page, step: 'undo' | 'redo'): Promise<string> {
  const mac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
  return `${mac ? 'Meta' : 'Control'}+${step === 'undo' ? '' : 'Shift+'}z`;
}

/** Opens a document's XML and presses the keys in it. */
async function inEditor(page: Page, file: string, keys: 'undo' | 'redo'): Promise<void> {
  await openFile(page, file);
  await page.locator(`.editor-host[data-editor-path="${file}"] .view-lines`).click();
  await page.keyboard.press(await historyKeys(page, keys));
}

/** Shows a screen and presses the keys on its canvas. */
async function onCanvas(page: Page, file: string, keys: 'undo' | 'redo'): Promise<void> {
  await showScreen(page, file);
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press(await historyKeys(page, keys));
}

test('undoing a size change in one document puts back the image, its settings and every document, and redo likewise, however invoked @cross-browser', async ({ page }) => {
  await withLogo(page);
  await expectSize(page, 16);
  await resize(page, 32);
  await expectSize(page, 32);

  // ⌘Z in the XML editor of one screen.
  await inEditor(page, THIRD, 'undo');
  await expectSize(page, 16);
  // The keys on another screen's canvas.
  await onCanvas(page, OTHER, 'redo');
  await expectSize(page, 32);
  await onCanvas(page, THIRD, 'undo');
  await expectSize(page, 16);
  // The widget's XML.
  await inEditor(page, BADGE, 'redo');
  await expectSize(page, 32);

  // The toolbar, on the screen the canvas shows.
  await showScreen(page, OTHER);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expectSize(page, 16);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expectSize(page, 32);

  // The menu.
  await openMenu(page, 'Edit');
  await page.getByRole('menuitem', { name: 'Undo', exact: true }).click();
  await expectSize(page, 16);
  await openMenu(page, 'Edit');
  await page.getByRole('menuitem', { name: 'Redo', exact: true }).click();
  await expectSize(page, 32);
});

test('quick undo and redo end on the right image, and saving or closing in between changes nothing @cross-browser', async ({ page }) => {
  await withLogo(page);
  await resize(page, 32);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.saveAll());
  await openFile(page, OTHER);
  await page.locator(`.editor-host[data-editor-path="${OTHER}"] .view-lines`).click();
  const [undoKeys, redoKeys] = [await historyKeys(page, 'undo'), await historyKeys(page, 'redo')];
  for (const key of [undoKeys, redoKeys, undoKeys, redoKeys, undoKeys]) await page.keyboard.press(key);
  await expectSize(page, 16);

  // A document saved and closed has no history left: it is set by a new edit.
  await page.keyboard.press(redoKeys);
  await expectSize(page, 32);
  await page.evaluate(async (file) => {
    const workspace = (window as unknown as TestHandle).__u8g2gl;
    await workspace.saveAll();
    workspace.documents.close(file);
  }, THIRD);
  expect(await page.evaluate((file) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(file) === undefined, THIRD)).toBe(true);
  await inEditor(page, OTHER, 'undo');
  await expectSize(page, 16);
  await inEditor(page, OTHER, 'redo');
  await expectSize(page, 32);
});

test('two size changes undo in order, and redo in order @cross-browser', async ({ page }) => {
  await withLogo(page);
  await resize(page, 32);
  await expectSize(page, 32);
  await resize(page, 48);
  await expectSize(page, 48);
  await inEditor(page, OTHER, 'undo');
  await expectSize(page, 32);
  await inEditor(page, THIRD, 'undo');
  await expectSize(page, 16);
  await inEditor(page, BADGE, 'redo');
  await expectSize(page, 32);
  await inEditor(page, BADGE, 'redo');
  await expectSize(page, 48);
});

test('a document edited since keeps those edits, and an element that can no longer be set is named @cross-browser', async ({ page }) => {
  const consts = WITH_LOGO.replace('    <images>', '    <consts>\n        <int name="w" value="32" />\n    </consts>\n    <images>');
  await withLogo(page, { 'globals.xml': consts });
  await resize(page, 32);
  const type = (file: string, from: string, to: string): Promise<void> =>
    page.evaluate(
      ({ file, from, to }) => {
        const { documents } = (window as unknown as TestHandle).__u8g2gl;
        documents.replaceText(file, documents.textOf(file)!.replace(from, to));
      },
      { file, from, to },
    );
  await type(THIRD, 'name="two" x="0"', 'name="two" x="5"');

  await inEditor(page, OTHER, 'undo');
  await expectSize(page, 16);
  expect(await textOf(page, THIRD)).toContain('name="two" x="5"');
  await inEditor(page, OTHER, 'redo');
  await expectSize(page, 32);
  expect(await textOf(page, THIRD)).toContain('name="two" x="5"');

  await type(THIRD, 'width="32"', 'width="#w"');
  await inEditor(page, OTHER, 'undo');
  await expect(question(page)).toContainText(`'two' in ${THIRD} cannot change size: its width, “#w”, comes from a constant.`);
  expect(await textOf(page, THIRD)).toContain('width="#w"');
  await expect.poll(() => xbm('images/logo.xbm').width).toBe(16);
  for (const file of [OTHER, BADGE]) expect(await textOf(page, file)).toContain('width="16" height="8"');
});

test('a file changed since is not written over, no other document is changed, and a message says what to do @cross-browser', async ({ page }) => {
  for (const changed of ['images/logo.xbm', SETTINGS_FILE]) {
    await withLogo(page);
    await resize(page, 32);
    await expectSize(page, 32);
    const mine = `${session!.read(changed)}\n`;
    session!.write(changed, mine);
    const image = session!.read('images/logo.xbm');
    const settings = session!.read(SETTINGS_FILE);
    await inEditor(page, OTHER, 'undo');
    await expect(question(page)).toContainText(`${changed} has changed since this size change`);
    await expect(question(page)).toContainText(`Only ${OTHER} was changed. Redo there to match the image again`);
    expect(session!.read('images/logo.xbm')).toBe(image);
    expect(session!.read(SETTINGS_FILE)).toBe(settings);
    expect(await textOf(page, OTHER)).toContain('width="16" height="8"');
    for (const file of [THIRD, BADGE]) expect(await textOf(page, file)).toContain('width="32" height="16"');
    await question(page).getByRole('button', { name: 'Close' }).click();
    await inEditor(page, OTHER, 'redo');
    await expectSize(page, 32);
  }
});
