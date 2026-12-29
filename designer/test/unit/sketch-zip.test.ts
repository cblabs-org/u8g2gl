/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/sketch-zip.test.ts
 * Purpose: The Arduino sketch's parts that no sample shows (H-1 B4): a name
 *          the IDE takes whatever the project is called, and a README that
 *          sends an author to the right library.
 * Description: Pure functions. The zip itself is sketch-zip.static.ts's.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { isSketchName } from '@u8g2gl/core/init/init-files.js';
import { sketchNameOf, sketchReadme } from '../../src/static/sketch-zip';

const RUNTIME = { major: 1, minor: 2, patch: 3 };

test('a sketch is always named as the Arduino IDE’s rule wants', () => {
  expect(sketchNameOf('smoke')).toBe('smoke');
  expect(sketchNameOf('--x')).toBe('x');
  for (const name of ['smoke', '-', '---', '-a', 'a'.repeat(200), `-${'b'.repeat(63)}`, '']) expect(isSketchName(sketchNameOf(name)), name).toBe(true);
});

test('the README names both libraries, the version, where it is, and the pin to fill in', () => {
  const release = sketchReadme('clock', RUNTIME, 'runtime-v1.2.3');
  expect(release).toContain('Install **U8g2**, by oliver');
  expect(release).toContain('version 1.2.3 or a later 1.x');
  expect(release).toContain('<https://github.com/cblabs-org/u8g2gl/releases/download/runtime-v1.2.3/u8g2gl-runtime-1.2.3.zip>');
  // The errors an author without one of them, or with an old one, sees.
  for (const error of ['U8g2lib.h: No such file', 'u8g2gl.h: No such file', 'already installed, but with a different version']) expect(release).toContain(error);
  expect(release).toContain('Open `clock.ino` and replace each `FILL_IN_PIN`');
  expect(release).toContain('Nano ESP32');
  // A build that is no release cannot name one.
  expect(sketchReadme('clock', RUNTIME, undefined)).toContain('<https://github.com/cblabs-org/u8g2gl/releases>');
});
