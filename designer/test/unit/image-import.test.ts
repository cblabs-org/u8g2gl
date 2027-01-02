/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/image-import.test.ts
 * Purpose: The image import's arithmetic: resizing, each adjustment and dithering
 *          method, transparency, the starting guess and the settings file.
 *          Pictures are small enough that every expected pixel is worked out by
 *          hand, and written as rows of `#` (lit) and `.` (dark).
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { parseXbm, type XbmImage } from '../../../cli/src/core/images/xbm';
import { writeXbm } from '../../../cli/src/core/images/xbm-write';
import { guessSettings } from '../../src/image-import/guess';
import {
  defaultSettings,
  fingerprint,
  flashBytes,
  readSettings,
  writeSettings,
  type SettingsFile,
} from '../../src/image-import/import-settings';
import { reduce, type ReduceSettings } from '../../src/image-import/reduce';
import { cropFits, resample, type GreyPicture, type RgbaPicture } from '../../src/image-import/resample';

const PLAIN: ReduceSettings = { brightness: 0, contrast: 0, threshold: 128, method: 'threshold', invert: false };

/** A grey picture from rows of values, opaque unless alpha rows are given. */
function greys(rows: number[][], alpha?: number[][]): GreyPicture {
  return {
    width: rows[0]?.length ?? 0,
    height: rows.length,
    grey: Uint8Array.from(rows.flat()),
    alpha: Uint8Array.from(alpha?.flat() ?? rows.flat().map(() => 255)),
  };
}

/** An RGBA picture from a function giving grey, or grey and alpha. */
function rgbaOf(width: number, height: number, at: (x: number, y: number) => number | [number, number]): RgbaPicture {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = at(x, y);
      const [grey, alpha] = typeof pixel === 'number' ? [pixel, 255] : pixel;
      rgba.set([grey, grey, grey, alpha], (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** An image as rows of `#` and `.`, reading XBM's packing. */
function art({ width, height, bytes }: XbmImage): string[] {
  const stride = Math.ceil(width / 8);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (((bytes[y * stride + (x >> 3)] ?? 0) >> (x & 7)) & 1 ? '#' : '.')).join(''),
  );
}

const whole = (picture: RgbaPicture, width: number, height: number): GreyPicture =>
  resample(picture, { x: 0, y: 0, width: picture.width, height: picture.height }, width, height);

test.describe('resample', () => {
  test('averages the area each result pixel covers', () => {
    const picture = rgbaOf(4, 2, (x, y) => [0, 100, 200, 255, 100, 200, 60, 55][y * 4 + x] ?? 0);
    // (0+100+100+200)/4 = 100; (200+255+60+55)/4 = 142.5, rounded up.
    expect([...whole(picture, 2, 1).grey]).toEqual([100, 143]);
  });

  test('weights part pixels', () => {
    // Three into two: each result pixel covers one and a half.
    const picture = rgbaOf(3, 1, (x) => [90, 30, 210][x] ?? 0);
    // (90 + 30/2) / 1.5 = 70; (30/2 + 210) / 1.5 = 150.
    expect([...whole(picture, 2, 1).grey]).toEqual([70, 150]);
  });

  test('repeats the nearest pixel when enlarging', () => {
    const picture = rgbaOf(2, 1, (x) => (x === 0 ? 10 : 200));
    const result = whole(picture, 5, 2);
    // Centres at 0.2, 0.6, 1.0, 1.4, 1.8 of a source pixel.
    expect([...result.grey]).toEqual([10, 10, 200, 200, 200, 10, 10, 200, 200, 200]);
  });

  test('crops first, and composites on white', () => {
    const picture = rgbaOf(3, 3, (x, y) => (x === 1 && y === 1 ? [0, 51] : [0, 255]));
    const result = resample(picture, { x: 1, y: 1, width: 1, height: 1 }, 1, 1);
    // Black at a fifth opacity on white.
    expect([...result.grey]).toEqual([204]);
    expect([...result.alpha]).toEqual([51]);
  });

  test('uses Rec. 601 weights', () => {
    const rgba = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
    expect([...whole({ width: 3, height: 1, rgba }, 3, 1).grey]).toEqual([76, 150, 29]);
  });

  test('handles a one-pixel picture', () => {
    const picture = rgbaOf(1, 1, () => 77);
    expect([...whole(picture, 1, 1).grey]).toEqual([77]);
    expect([...whole(picture, 3, 2).grey]).toEqual([77, 77, 77, 77, 77, 77]);
  });

  test('refuses a crop outside the picture and an impossible size', () => {
    const picture = rgbaOf(4, 4, () => 0);
    for (const crop of [
      { x: -1, y: 0, width: 2, height: 2 },
      { x: 0, y: 0, width: 5, height: 1 },
      { x: 0, y: 3, width: 1, height: 2 },
      { x: 0, y: 0, width: 0, height: 1 },
      { x: 0.5, y: 0, width: 1, height: 1 },
    ]) {
      expect(cropFits(crop, 4, 4)).toBe(false);
      expect(() => resample(picture, crop, 2, 2)).toThrow(RangeError);
    }
    expect(() => resample(picture, { x: 0, y: 0, width: 4, height: 4 }, 0, 1)).toThrow(RangeError);
  });

  test('shrinks a 12-megapixel picture in well under a second', () => {
    const picture: RgbaPicture = { width: 4000, height: 3000, rgba: new Uint8Array(4000 * 3000 * 4).fill(200) };
    const start = performance.now();
    const result = whole(picture, 128, 96);
    const took = performance.now() - start;
    console.log(`4000x3000 to 128x96: ${took.toFixed(0)} ms`);
    // Loose, so that a busy machine does not fail it.
    expect(took).toBeLessThan(2000);
    // 200 at alpha 200 on white: (200*200 + 255*55 + 127) / 255 = 212.
    expect(result.grey.every((value) => value === 212)).toBe(true);
  });
});

test.describe('reduce', () => {
  test('lights bright pixels at or above the threshold, and dark ones when inverted', () => {
    const picture = greys([[0, 127, 128, 255]]);
    expect(art(reduce(picture, PLAIN))).toEqual(['..##']);
    expect(art(reduce(picture, { ...PLAIN, invert: true }))).toEqual(['##..']);
    expect(art(reduce(picture, { ...PLAIN, threshold: 0 }))).toEqual(['####']);
    expect(art(reduce(picture, { ...PLAIN, threshold: 255 }))).toEqual(['...#']);
  });

  test('packs rows of any width, leftmost pixel in the low bit', () => {
    const picture = greys([
      [255, 0, 0, 0, 0, 0, 0, 0, 255],
      [0, 255, 0, 0, 0, 0, 0, 255, 0],
    ]);
    expect(reduce(picture, PLAIN).bytes).toEqual([0x01, 0x01, 0x82, 0x00]);
  });

  test('brightness shifts the grey values', () => {
    const picture = greys([[0, 77, 78, 200]]);
    // +20 adds 51: 77 reaches 128.
    expect(art(reduce(picture, { ...PLAIN, brightness: 20 }))).toEqual(['.###']);
    expect(art(reduce(picture, { ...PLAIN, brightness: 100 }))).toEqual(['####']);
    expect(art(reduce(picture, { ...PLAIN, brightness: -100 }))).toEqual(['....']);
  });

  test('contrast turns about mid grey, after brightness', () => {
    const picture = greys([[100, 127, 129, 156]]);
    // -100 makes all 128.
    expect(art(reduce(picture, { ...PLAIN, contrast: -100 }))).toEqual(['####']);
    // +100 sends 127 to 0 and 129 to 255, so a high threshold tells them apart.
    expect(art(reduce(picture, { ...PLAIN, contrast: 100, threshold: 200 }))).toEqual(['..##']);
    // Brightness first: -100 leaves black, which no contrast then lifts past mid.
    expect(art(reduce(picture, { ...PLAIN, brightness: -100, contrast: -50, threshold: 100 }))).toEqual(['....']);
  });

  test('Floyd-Steinberg diffuses the error', () => {
    // (0,0) 100: off; right +43, below +31, below-right the remainder, 8, and
    //       the below-left share, 18, falls outside.
    // (1,0) 143: on, error -112; below-left -21, below -35, and no others.
    // (0,1) 100+31-21 = 110: off; right +48.
    // (1,1) 100+8-35+48 = 121: off.
    const picture = greys([
      [100, 100],
      [100, 100],
    ]);
    expect(art(reduce(picture, { ...PLAIN, method: 'floyd-steinberg' }))).toEqual(['.#', '..']);
  });

  test('Atkinson spreads six eighths of the error', () => {
    // 96 off, share 12 right and two right.
    // 96+12=108 off, share 13: third pixel gets 96+12+13=121, off; share 15 to the
    // fourth, which has 96+13+15=124: off. A full spread would have lit one.
    const picture = greys([[96, 96, 96, 96]]);
    expect(art(reduce(picture, { ...PLAIN, method: 'atkinson' }))).toEqual(['....']);
    // 120: off, share 15; 135: on, e=-120, share -15; 120+15-15=120 off.
    expect(art(reduce(greys([[120, 120, 120]]), { ...PLAIN, method: 'atkinson' }))).toEqual(['.#.']);
  });

  test('ordered dithering follows the Bayer matrix', () => {
    const picture = greys(Array.from({ length: 4 }, () => [128, 128, 128, 128]));
    // At 128 the eight matrix entries 0..7 are lit: a checkerboard.
    expect(art(reduce(picture, { ...PLAIN, method: 'ordered' }))).toEqual(['#.#.', '.#.#', '#.#.', '.#.#']);
    // Grey 40: the cutoffs are 8.5 + 15.9*step, so steps 0 and 1 are lit.
    const dim = greys(Array.from({ length: 4 }, () => [40, 40, 40, 40]));
    expect(art(reduce(dim, { ...PLAIN, method: 'ordered' }))).toEqual(['#...', '....', '..#.', '....']);
  });

  test('a picture of one colour: black stays dark and white lit, in every method', () => {
    for (const method of ['threshold', 'floyd-steinberg', 'atkinson', 'ordered'] as const) {
      expect(art(reduce(greys([[0, 0], [0, 0]]), { ...PLAIN, method }))).toEqual(['..', '..']);
      expect(art(reduce(greys([[255, 255], [255, 255]]), { ...PLAIN, method }))).toEqual(['##', '##']);
      expect(art(reduce(greys([[255, 255]]), { ...PLAIN, method, invert: true }))).toEqual(['..']);
    }
  });

  test('never lights a pixel under half opaque, inverted or not', () => {
    const picture = greys([[255, 255, 0, 0]], [[127, 128, 127, 128]]);
    for (const method of ['threshold', 'floyd-steinberg', 'atkinson', 'ordered'] as const) {
      expect(art(reduce(picture, { ...PLAIN, method }))).toEqual(['.#..']);
      expect(art(reduce(picture, { ...PLAIN, method, invert: true }))).toEqual(['...#']);
    }
  });

  test('averages alpha through a resize', () => {
    // Pairs: both clear; one clear of two (255/2 rounds to 128, so half); both solid.
    const picture = rgbaOf(6, 1, (x) => (x < 3 ? [0, 0] : [0, 255]));
    // The half-covered pixel's grey is 128, black blended with the white behind,
    // so a threshold above that counts it as dark.
    const inverted = reduce(whole(picture, 3, 1), { ...PLAIN, threshold: 200, invert: true });
    expect(art(inverted)).toEqual(['.##']);
  });

  test('a finished image survives writing and reading as .xbm', () => {
    const image = reduce(greys([[255, 0, 255, 0, 255, 0, 255, 0, 255]]), PLAIN);
    expect(parseXbm(writeXbm('a', image))).toEqual(image);
  });
});

test.describe('guessSettings', () => {
  const display = { width: 128, height: 64 };
  // A square in the middle, on a ground.
  const logo = (ink: number | [number, number], ground: number | [number, number]): RgbaPicture =>
    rgbaOf(20, 10, (x, y) => (x >= 5 && x < 15 && y >= 3 && y < 7 ? ink : ground));

  test('inverts a dark drawing on a light or transparent ground', () => {
    for (const ground of [255, [0, 0]] as const) {
      expect(guessSettings(logo(0, ground as number | [number, number]), display)).toMatchObject({
        method: 'threshold',
        invert: true,
      });
    }
  });

  test('does not invert a light drawing on a dark or transparent ground', () => {
    expect(guessSettings(logo(255, 0), display)).toMatchObject({ method: 'threshold', invert: false });
    expect(guessSettings(logo(255, [0, 0]), display)).toMatchObject({ method: 'threshold', invert: false });
  });

  test('does not invert a picture of one colour, or of nothing', () => {
    for (const pixel of [255, 0, [0, 0]] as const) {
      const picture = rgbaOf(4, 4, () => pixel as number | [number, number]);
      expect(guessSettings(picture, display)).toMatchObject({ method: 'threshold', invert: false });
    }
  });

  test('starts a photo on Floyd-Steinberg, not inverted', () => {
    // Every grey level about equally often.
    const photo = rgbaOf(256, 128, (x) => x);
    expect(guessSettings(photo, display)).toMatchObject({ method: 'floyd-steinberg', invert: false });
  });

  test('fits the display, keeping the shape and never enlarging', () => {
    const size = (width: number, height: number): [number, number] => {
      const settings = guessSettings(rgbaOf(width, height, () => 0), display);
      return [settings.width, settings.height];
    };
    expect(size(400, 300)).toEqual([85, 64]);
    expect(size(600, 100)).toEqual([128, 21]);
    expect(size(20, 10)).toEqual([20, 10]);
    expect(size(1000, 1)).toEqual([128, 1]);
    expect(size(1, 1)).toEqual([1, 1]);
    expect(guessSettings(rgbaOf(20, 10, () => 0), display).crop).toEqual({ x: 0, y: 0, width: 20, height: 10 });
  });
});

test.describe('the settings file', () => {
  const file: SettingsFile = {
    original: 'logo.png',
    fingerprint: '16x16-0123456789abcdef',
    settings: { ...defaultSettings(300, 200), width: 96, height: 64, method: 'atkinson', brightness: -10 },
  };
  const json = (change: (data: Record<string, unknown>) => void): string => {
    const data = JSON.parse(writeSettings(file)) as Record<string, unknown>;
    change(data);
    return JSON.stringify(data);
  };

  test('reads back what it wrote, with keys in a fixed order', () => {
    const text = writeSettings(file);
    expect(readSettings(text)).toEqual(file);
    expect(Object.keys(JSON.parse(text) as object)).toEqual([
      'version', 'original', 'fingerprint', 'crop', 'width', 'height',
      'brightness', 'contrast', 'threshold', 'method', 'invert',
    ]);
    expect(text.endsWith('}\n')).toBe(true);
  });

  test('refuses a newer version, saying so', () => {
    const result = readSettings(json((data) => Object.assign(data, { version: 2, extra: 1 })));
    expect(result).toEqual({ reason: expect.stringContaining('newer') });
  });

  test('refuses a damaged file', () => {
    const damaged = [
      '', '{', 'null', '[]', '{}',
      writeSettings(file).slice(0, 40),
      json((data) => delete data.threshold),
      json((data) => (data.extra = 1)),
      json((data) => (data.version = 0)),
      json((data) => (data.version = '1')),
      json((data) => (data.crop = null)),
      json((data) => (data.crop = { x: 0, y: 0, width: 1 })),
    ];
    for (const text of damaged) {
      expect(Object.keys(readSettings(text)), text).toEqual(['reason']);
    }
  });

  test('refuses every value outside its range', () => {
    const bad: Record<string, unknown[]> = {
      original: ['', '.', '..', 'a/b.png', '..\\b.png', 3],
      fingerprint: ['', 3],
      width: [0, -1, 1.5, '16', 50_000_001, 1_000_000],
      height: [0, 2.5, null],
      brightness: [-101, 101, 0.5],
      contrast: [-101, 101, 'x'],
      threshold: [-1, 256, 12.5],
      method: ['dither', '', 1],
      invert: [0, 'true'],
    };
    for (const [key, values] of Object.entries(bad)) {
      for (const value of values) {
        const text = json((data) => (data[key] = value));
        expect(Object.keys(readSettings(text)), `${key} = ${String(value)}`).toEqual(['reason']);
      }
    }
    for (const [key, value] of [['x', -1], ['y', -1], ['width', 0], ['height', 0], ['x', 0.5]] as const) {
      const text = json((data) => ((data.crop as Record<string, unknown>)[key] = value));
      expect(Object.keys(readSettings(text)), `crop.${key} = ${value}`).toEqual(['reason']);
    }
    // 10,000 square is over the pixel limit though each side is within it.
    expect(Object.keys(readSettings(json((data) => Object.assign(data, { width: 10_000, height: 10_000 }))))).toEqual(['reason']);
  });

  test('fingerprints the size and the bytes', () => {
    const image = { width: 8, height: 2, bytes: [1, 2] };
    expect(fingerprint(image)).toMatch(/^8x2-[0-9a-f]{16}$/);
    expect(fingerprint({ ...image })).toBe(fingerprint(image));
    expect(fingerprint({ ...image, bytes: [1, 3] })).not.toBe(fingerprint(image));
    expect(fingerprint({ ...image, width: 4 })).not.toBe(fingerprint(image));
  });

  test('counts flash a row at a time', () => {
    expect([flashBytes(16, 16), flashBytes(64, 64), flashBytes(9, 2), flashBytes(1, 1)]).toEqual([32, 512, 4, 1]);
  });
});
