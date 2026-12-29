/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/add-view.test.ts
 * Purpose: "Add `<view>`" on text: a screen with no `<view>` is recognised
 *          from the validator's own diagnostic, run through the live
 *          pipeline, and no other row is offered the fix; the fix writes an
 *          empty `<view>` after whatever the screen holds, indented as the
 *          designer's inserts are, after which the project has no error; applied through the
 *          canvas's edit path it is one undo stop; and a stale click on a
 *          screen that has its `<view>` writes nothing.
 */

import { expect, test } from '@playwright/test';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { addViewEdits, isMissingView, lacksView } from '../../src/editing/add-view';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { toProblemRows } from '../../src/pipeline/diagnostics';
import { ProjectModelCache } from '../../src/project/project-model';
import { FakeModel } from './support/fake-model';

const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const PROJECT = '<u8g2gl schema="0.7" name="n" version="1.0.0">\n    <targets>\n        <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n    </targets>\n</u8g2gl>\n';

/** The Problems rows of a project whose one screen is `screen`. */
function rows(screen: string) {
  const texts = new Map([
    ['u8g2gl.xml', PROJECT],
    [SCREEN, screen],
  ]);
  return toProblemRows(runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN }).diagnostics);
}

test('a screen with no <view> is recognised from the validator’s own diagnostic, and nothing else is', () => {
  const bare = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="home">\n</screen>\n';
  const found = rows(bare).filter((row) => isMissingView(row, bare));
  expect(found.length).toBeGreaterThan(0);
  expect(found.every((row) => row.code === 'U8G2GL_MISSING_REQUIRED' && row.file === SCREEN)).toBe(true);
  // The same code for another fault (no name) on a screen that has its <view> is not offered the fix.
  const nameless = '<screen>\n    <view>\n    </view>\n</screen>\n';
  const other = rows(nameless).filter((row) => row.code === 'U8G2GL_MISSING_REQUIRED');
  expect(other.length).toBeGreaterThan(0);
  expect(other.some((row) => isMissingView(row, nameless))).toBe(false);
  // Not a screen file, not a document, or another code: no.
  expect(isMissingView({ code: 'U8G2GL_MISSING_REQUIRED', file: 'globals.xml' }, '<globals>\n</globals>\n')).toBe(false);
  expect(isMissingView({ code: 'U8G2GL_MISSING_REQUIRED', file: SCREEN }, undefined)).toBe(false);
  expect(isMissingView({ code: 'U8G2GL_INVALID_NAME', file: SCREEN }, bare)).toBe(false);
});

test('the fix writes an empty <view> after what the screen holds, indented as inserts are, and the error goes', () => {
  // Nothing nested to learn the step from: the CST's default step.
  const bare = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="home">\n</screen>\n';
  const fixed = applyEdits(bare, addViewEdits(bare, SCREEN));
  expect(fixed).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<screen name="home">\n  <view>\n  </view>\n</screen>\n');
  expect(rows(fixed).filter((row) => row.severity === 'error')).toEqual([]);
  // A self-closing screen opens; a screen holding <styles> keeps them first, its indentation copied.
  expect(applyEdits('<screen name="home" />\n', addViewEdits('<screen name="home" />\n', SCREEN))).toMatch(/^<screen name="home">\n\s+<view>\n\s+<\/view>\n<\/screen>\n$/);
  const styled = '<screen name="home">\n    <styles>\n    </styles>\n</screen>\n';
  expect(applyEdits(styled, addViewEdits(styled, SCREEN))).toBe('<screen name="home">\n    <styles>\n    </styles>\n    <view>\n    </view>\n</screen>\n');
});

test('a screen that has its <view>, or text that is not a screen, gets no edit', () => {
  const whole = '<screen name="home">\n    <view>\n    </view>\n</screen>\n';
  expect(lacksView(whole, SCREEN)).toBe(false);
  expect(addViewEdits(whole, SCREEN)).toEqual([]);
  expect(addViewEdits('<globals>\n</globals>\n', SCREEN)).toEqual([]);
});

test('applied through the canvas editor, the fix is one undo stop: one undo restores the screen exactly', () => {
  const bare = '<screen name="home">\n</screen>\n';
  const model = new FakeModel(bare);
  const editor = new CanvasEditor(() => model);
  expect(editor.apply(SCREEN, (text) => addViewEdits(text, SCREEN))).toBe(true);
  expect(model.getValue()).toBe('<screen name="home">\n  <view>\n  </view>\n</screen>\n');
  // A second click, on the fixed text, writes nothing.
  expect(editor.apply(SCREEN, (text) => addViewEdits(text, SCREEN))).toBe(false);
  model.undo();
  expect(model.getValue()).toBe(bare);
});
