/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/rebuild-on-save.test.ts
 * Purpose: The two rules U-1 WO4 adds to the editor build: which saved files
 *          request one, and which refusals of a scene mean the loaded build is
 *          out of date for it rather than that the XML is wrong.
 * Description: Pure functions, called with literal paths and the bridge's own
 *              refusal texts (wasm/bridge.cpp's bind_object()). The end to end
 *              tests drive both through a real toolchain (rebuild-on-save.spec.ts).
 */

import { expect, test } from '@playwright/test';
import { affectsEditorBuild, isOutOfDateRefusal } from '../../src/wasm/editor-wasm-controller';

test('a saved globals.xml or screen requests an editor build, as widgets/ and u8g2gl.xml do', () => {
  for (const path of [
    'u8g2gl.xml',
    'globals.xml',
    'screens/screen_main.xml',
    'screens/screen_departures.xml',
    'widgets/wd_board/wd_board.xml',
    'widgets/wd_board/wd_board.cpp',
  ]) {
    expect(affectsEditorBuild(path), path).toBe(true);
  }
});

test('nothing else does: fonts, images, sample sets, previews, and files that only look like screens', () => {
  for (const path of [
    'fonts/clock.bdf',
    'images/logo.png',
    'samples/morning.xml',
    'screens/main.xml',
    'screens/screen_main.txt',
    'screens/nested/screen_main.xml',
    'other/globals.xml',
    'README.md',
  ]) {
    expect(affectsEditorBuild(path), path).toBe(false);
  }
});

test("the binding pool's refusals, from the project's own build with no errors, mean the build is out of date", () => {
  expect(isOutOfDateRefusal("label_1: binding 'bind_text' refused", 0, false)).toBe(true);
  expect(isOutOfDateRefusal("row_3: flag directive 'bind_flag_if_eq' refused", 0, false)).toBe(true);
});

test('the same text from the framework build, or with errors standing, is not', () => {
  expect(isOutOfDateRefusal("label_1: binding 'bind_text' refused", 0, true)).toBe(false);
  expect(isOutOfDateRefusal("label_1: binding 'bind_text' refused", 1, false)).toBe(false);
  expect(isOutOfDateRefusal("row_3: flag directive 'bind_flag_if_eq' refused", 2, true)).toBe(false);
});

test("any other refusal is not, even from the project's own build with no errors", () => {
  for (const refusal of [
    "label_1: binding names unknown subject 'label_1_text'",
    'label_1: flag directive names unknown subject',
    'label_1: construction refused',
    'label_1.text: property set refused',
    "screen 'main' not found in scene",
    "label_1: binding 'bind_text' refused, and more",
    '',
  ]) {
    expect(isOutOfDateRefusal(refusal, 0, false), refusal).toBe(false);
  }
});
