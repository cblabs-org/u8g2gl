/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/image-import-window.test.ts
 * Purpose: The import window's rules without a browser: what a file is and how
 *          large, the working copy's averaging and transparency, the kept PNG,
 *          and the window's model: sizes, crops, names, pasted arrays.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { decodePng, findByteArrays } from '../../../cli/src/core/images/index';
import { encodeCopy } from '../../src/image-import/copy-png';
import { ImageImport, type ImportRequest } from '../../src/image-import/image-import';
import { ArrayModel, dragCrop, guessArraySize, nameProblem, PictureModel } from '../../src/image-import/import-model';
import { readSettings, writeSettings } from '../../src/image-import/import-settings';
import { readHeader, sniffFormat } from '../../src/image-import/picture-header';
import type { RgbaPicture } from '../../src/image-import/resample';
import { Averager, workingSize } from '../../src/image-import/working-copy';

const DISPLAY = { width: 128, height: 64 };
const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));
const be32 = (n: number): number[] => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number): number[] => [n & 255, n >> 8];
const le32 = (n: number): number[] => [...le16(n & 0xffff), ...le16(n >>> 16)];
const reasonOf = (value: unknown): string => (value as { reason?: string }).reason ?? '';

const png = (width: number, height: number) => Uint8Array.from([0x89, ...ascii('PNG\r\n\x1a\n'), ...be32(13), ...ascii('IHDR'), ...be32(width), ...be32(height)]);
const jpeg = (width: number, height: number) =>
  Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]);
const bmp = (width: number, height: number) =>
  Uint8Array.from([...ascii('BM'), ...le32(0), ...le32(0), ...le32(54), ...le32(40), ...le32(width), ...le32(height)]);
/** A GIF's blocks, without colour tables or real image data. */
const gif = (width: number, height: number, frames: number) =>
  Uint8Array.from([
    ...ascii('GIF89a'), ...le16(width), ...le16(height), 0, 0, 0,
    ...Array.from({ length: frames }, () => [0x21, 0xf9, 4, 0, 0, 0, 0, 0, 0x2c, 0, 0, 0, 0, ...le16(width), ...le16(height), 0, 2, 2, 0x44, 1, 0]).flat(),
    0x3b,
  ]);

/** An RGBA picture from a function giving one pixel. */
function picture(width: number, height: number, at: (x: number, y: number) => number[]): RgbaPicture {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) rgba.set(at(x, y), (y * width + x) * 4);
  return { width, height, rgba };
}

/** Averages a picture, fed in tiles of a size. */
function averaged(source: RgbaPicture, width: number, height: number, tile = 1024): number[] {
  const averager = new Averager(source, { width, height });
  for (let top = 0; top < source.height; top += tile) {
    for (let left = 0; left < source.width; left += tile) {
      const w = Math.min(tile, source.width - left);
      const h = Math.min(tile, source.height - top);
      const part = picture(w, h, (x, y) => {
        const at = ((top + y) * source.width + left + x) * 4;
        return [...source.rgba.subarray(at, at + 4)];
      });
      averager.add(part.rgba, left, top, w, h);
    }
  }
  return [...averager.finish().rgba];
}

test('a picture is known by its first bytes, whatever it is called', () => {
  expect(readHeader(png(3, 4))).toEqual({ format: 'png', width: 3, height: 4, moving: false });
  expect(readHeader(jpeg(640, 480))).toEqual({ format: 'jpeg', width: 640, height: 480, moving: false });
  expect(readHeader(bmp(5, -6 >>> 0))).toEqual({ format: 'bmp', width: 5, height: 6, moving: false });
  expect(readHeader(gif(7, 8, 1))).toEqual({ format: 'gif', width: 7, height: 8, moving: false });
  expect(readHeader(gif(7, 8, 3))).toMatchObject({ moving: true });
  expect(reasonOf(sniffFormat(Uint8Array.from(ascii('<?xml version="1.0"?><svg/>'))))).toContain('SVG');
  expect(reasonOf(sniffFormat(Uint8Array.from(ascii('RIFF0000WEBPVP8 '))))).toContain('WebP');
  expect(reasonOf(readHeader(Uint8Array.from(ascii('hello'))))).toContain('not a picture');
});

test('an enormous or damaged header is refused', () => {
  for (const bytes of [png(10_000, 5001), jpeg(60_000, 60_000), bmp(10_000, 10_000), gif(65_535, 65_535, 1)]) {
    expect(reasonOf(readHeader(bytes))).toContain('50 million');
  }
  expect(readHeader(png(10_000, 5000))).toMatchObject({ width: 10_000 });
  for (const bytes of [png(0, 4), png(3, 4).subarray(0, 20), jpeg(3, 4).subarray(0, 10), bmp(3, 4).subarray(0, 20), gif(0, 0, 0)]) {
    expect(reasonOf(readHeader(bytes))).toContain('damaged');
  }
});

test('the working copy is at most 1024 on its long side and never enlarged', () => {
  expect(workingSize(4000, 3000)).toEqual({ width: 1024, height: 768 });
  expect(workingSize(100, 5000)).toEqual({ width: 20, height: 1024 });
  expect(workingSize(16, 16)).toEqual({ width: 16, height: 16 });
  expect(workingSize(1_000_000, 1)).toEqual({ width: 1024, height: 1 });
});

test('the copy averages the area each pixel covers, in any tiling', () => {
  const ramp = picture(3, 1, (x) => [x * 90, x * 90, x * 90, 255]);
  // Two result pixels, each one and a half source pixels: (0 + 90/2) / 1.5 and (90/2 + 180) / 1.5.
  expect(averaged(ramp, 2, 1)).toEqual([30, 30, 30, 255, 150, 150, 150, 255]);
  const noisy = picture(37, 23, (x, y) => [(x * 31) & 255, (y * 57) & 255, (x * y) & 255, (x * 13 + y) & 255]);
  expect(averaged(noisy, 11, 7, 5)).toEqual(averaged(noisy, 11, 7));
  // At its own size nothing changes, but a clear pixel has no colour.
  const same = picture(2, 1, (x) => (x === 0 ? [10, 20, 30, 200] : [99, 99, 99, 0]));
  expect(averaged(same, 2, 1)).toEqual([10, 20, 30, 200, 0, 0, 0, 0]);
});

test('transparency is kept, and no colour bleeds from clear pixels', () => {
  const half = picture(2, 2, (x) => (x === 0 ? [200, 100, 0, 255] : [0, 255, 255, 0]));
  expect(averaged(half, 1, 1)).toEqual([200, 100, 0, 128]);
});

test('the kept PNG reads back to the same pixels and carries nothing else', async () => {
  const source = picture(33, 9, (x, y) => [x * 7, y * 28, 5, (x + y) % 3 === 0 ? 1 : 255]);
  const bytes = await encodeCopy(source);
  const back = await decodePng(bytes);
  expect(back).toMatchObject({ width: 33, height: 9 });
  expect([...(back as { rgba: Uint8Array }).rgba]).toEqual([...source.rgba]);
  const chunks: string[] = [];
  const view = new DataView(bytes.buffer);
  for (let at = 8; at < bytes.length; at += view.getUint32(at) + 12) chunks.push(String.fromCharCode(...bytes.subarray(at + 4, at + 8)));
  expect(chunks).toEqual(['IHDR', 'IDAT', 'IEND']);
});

const square = picture(100, 100, (x) => [x * 2, x * 2, x * 2, 255]);
const newModel = (takenNames: string[] = []) => new PictureModel({ copy: square, display: DISPLAY, takenNames, fileName: 'My Logo.png' });

test('a linked size follows the crop into the display, then into the size chosen', () => {
  const model = newModel();
  expect(model.settings).toMatchObject({ width: 64, height: 64 });
  expect(model.linked).toBe(true);
  model.setCrop({ x: 0, y: 0, width: 100, height: 50 });
  // Fitted to the display, but never larger than the crop.
  expect(model.settings).toMatchObject({ width: 100, height: 50 });
  model.setSide('width', 32);
  expect(model.settings).toMatchObject({ width: 32, height: 16 });
  model.setCrop({ x: 0, y: 0, width: 100, height: 100 });
  expect(model.settings).toMatchObject({ width: 16, height: 16 });
  model.setCrop({ x: 0, y: 0, width: 100, height: 50 });
  expect(model.settings).toMatchObject({ width: 32, height: 16 });
  model.setLinked(false);
  model.setSide('height', 40);
  model.setCrop({ x: 0, y: 0, width: 10, height: 10 });
  expect(model.settings).toMatchObject({ width: 32, height: 40 });
  model.fitDisplay();
  expect(model.settings).toMatchObject({ width: 64, height: 64 });
  model.setSide('width', 5000);
  expect(model.settings).toMatchObject({ width: 1024, height: 1024 });
  model.reset();
  expect(model.settings).toMatchObject({ width: 64, height: 64, crop: { width: 100, height: 100 } });
});

test('a crop is held inside the picture, typed or dragged', () => {
  const model = newModel();
  model.setCrop({ x: 90, y: -5, width: 50, height: 0 });
  expect(model.settings.crop).toEqual({ x: 90, y: 0, width: 10, height: 1 });
  const crop = { x: 10, y: 10, width: 20, height: 20 };
  expect(dragCrop(crop, 'move', 100, -100, 100, 100)).toEqual({ x: 80, y: 0, width: 20, height: 20 });
  expect(dragCrop(crop, 'se', 5, 200, 100, 100)).toEqual({ x: 10, y: 10, width: 25, height: 90 });
  expect(dragCrop(crop, 'nw', 100, 100, 100, 100)).toEqual({ x: 29, y: 29, width: 1, height: 1 });
  expect(dragCrop(crop, 'e', -100, 7, 100, 100)).toEqual({ x: 10, y: 10, width: 1, height: 20 });
});

test('names follow the file chooser, and a clash or a bad name is said', () => {
  expect(newModel().name).toBe('my_logo');
  expect(newModel(['my_logo']).name).toBe('my_logo_2');
  expect(nameProblem('logo_', [])).toBeUndefined();
  for (const bad of ['', 'Logo', '1up', 'a__b', 'int', 'a-b', '_a']) expect(nameProblem(bad, []), bad).toBeDefined();
  expect(nameProblem('logo', ['logo'])).toContain('already');
});

test('adjusting with the saved settings and copy gives the identical image', async () => {
  const model = newModel();
  model.setCrop({ x: 7, y: 3, width: 61, height: 44 });
  model.adjust({ method: 'atkinson', brightness: 12, contrast: -8 });
  const image = model.image();
  const file = model.settingsFile(image);
  expect(file.original).toBe('my_logo.png');
  const copy = (await decodePng(await encodeCopy(model.copy))) as RgbaPicture;
  const again = new PictureModel({ copy, display: DISPLAY, takenNames: ['my_logo'], adjusting: { name: 'my_logo', file: readSettings(writeSettings(file)) as never } });
  expect(again.image()).toEqual(image);
  expect(again.settings).toEqual(model.settings);
  expect(again.nameProblem).toBeUndefined();
  expect(again.renamable).toBe(false);
  expect(() => new PictureModel({ copy: picture(4, 4, () => [0, 0, 0, 255]), display: DISPLAY, takenNames: [], adjusting: { name: 'my_logo', file } })).toThrow(RangeError);
});

test('a pasted array: its size, the other arrays, invert and what cannot be used', () => {
  const arrays = findByteArrays(`
    #define dot_width 3
    #define dot_height 1
    static const uint16_t wide[] = { 1, 2 };
    static const unsigned char dot_bits[] = { 0x01, 0x02 };
    const uint8_t PROGMEM bare[] = { 1, 2, 3, 4, 5, 6, 7, 8 };`);
  const model = new ArrayModel(arrays, []);
  expect(model.name).toBe('dot');
  expect(model.image()).toEqual({ width: 3, height: 1, bytes: [1] });
  expect(model.extraBytes).toBe(1);
  model.setInvert(true);
  expect(model.image()).toEqual({ width: 3, height: 1, bytes: [6] });
  model.setSide('height', 9);
  expect(reasonOf(model.image())).toContain('needs 9 bytes');
  model.choose(2);
  expect([model.width, model.height, model.name]).toEqual([8, 8, 'bare']);
  model.choose(0);
  expect(reasonOf(model.image())).toContain('wider than a byte');
  model.setName('mine');
  model.choose(1);
  expect(model.name).toBe('mine');
  expect(guessArraySize(1024)).toEqual({ width: 128, height: 64 });
  expect(guessArraySize(10)).toEqual({ width: 16, height: 5 });
  expect(guessArraySize(0)).toEqual({ width: 8, height: 1 });
});

test('the window opens for one request at a time, and closing calls nothing', () => {
  const imports = new ImageImport();
  let called = 0;
  const request: ImportRequest = { source: { kind: 'text', text: '' }, display: DISPLAY, takenNames: [], onResult: () => (called += 1) };
  expect(imports.open(request)).toBe(true);
  expect(imports.open(request)).toBe(false);
  imports.close();
  expect(imports.request.get()).toBeUndefined();
  expect(called).toBe(0);
});
