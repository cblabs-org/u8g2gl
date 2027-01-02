/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/sample-pictures.test.ts
 * Purpose: The "Imported pictures" sample's kept originals are the import's own:
 *          run through it again with their kept settings, each gives the
 *          sample's `.xbm` byte for byte, so "Adjust image…" starts from what
 *          is on the screen.
 *
 * Exports: none; Playwright runner tests.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { decodePng, writeXbm } from '../../../cli/src/core/images/index';
import { PictureModel } from '../../src/image-import/import-model';
import { fingerprint, readSettings } from '../../src/image-import/import-settings';

const IMAGES = join(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), 'test', 'samples', 'pictures', 'project', 'images');
/** Every image with a kept original: all but the pasted C array. */
const KEPT = ['atkinson', 'floyd', 'landscape', 'logo', 'ordered', 'threshold'];

test('every imported picture but the C array keeps its original', () => {
  expect(readdirSync(join(IMAGES, 'originals')).sort()).toEqual(KEPT.flatMap((name) => [`${name}.json`, `${name}.png`]));
});

for (const name of KEPT) {
  test(`${name}: its original and settings give its .xbm again`, async () => {
    const file = readSettings(readFileSync(join(IMAGES, 'originals', `${name}.json`), 'utf8'));
    if ('reason' in file) throw new Error(String(file.reason));
    const copy = await decodePng(readFileSync(join(IMAGES, 'originals', file.original)));
    if ('reason' in copy) throw new Error(String(copy.reason));
    const model = new PictureModel({ copy, display: { width: 256, height: 64 }, takenNames: [], adjusting: { name, file } });
    const image = model.image();
    if ('reason' in image) throw new Error(String(image.reason));
    expect(writeXbm(name, image)).toBe(readFileSync(join(IMAGES, `${name}.xbm`), 'utf8'));
    expect(fingerprint(image)).toBe(file.fingerprint);
  });
}
