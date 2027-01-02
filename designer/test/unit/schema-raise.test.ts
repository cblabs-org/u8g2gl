/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/schema-raise.test.ts
 * Purpose: An edit that writes an attribute schema 1.1 added makes the project
 *          a 1.1 one, and no other edit touches its number.
 * Description: `schemaRaise()` over the framework's own manifests, and the
 *              canvas's edit path landing its answer. That one undo takes both
 *              back is Monaco's doing, so e2e/schema-raise.spec.ts has it.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, type TextEdit } from '@u8g2gl/core/cst/index.js';
import { frameworkRegistry } from '../../../cli/test/helpers/manifest-registry';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { schemaRaise } from '../../src/editing/schema-raise';
import { attributeEdits } from '../../src/panel/commit-edits';
import { screenCallbackEdits } from '../../src/panel/screen-callbacks';
import { FakeModel } from './support/fake-model';

const FILE = 'screens/screen_home.xml';
const SCREEN = '<screen name="home">\n  <view>\n    <u8g2gl_box name="a" x="1" y="2" width="8" height="8" />\n  </view>\n</screen>\n';
const project = (schema: string): string => `<u8g2gl schema="${schema}" name="p" version="1.0.0">\n</u8g2gl>\n`;
const manifests = frameworkRegistry();

/** `u8g2gl.xml` after an edit to the screen. */
const after = (edits: readonly TextEdit[], schema = '1.0'): string =>
  applyEdits(project(schema), schemaRaise(FILE, SCREEN, edits, project(schema), manifests));

test('a colour on a shape makes a 1.0 project a 1.1 one', () => {
  expect(after(attributeEdits(SCREEN, FILE, ['a'], 'draw_color', 'xor'))).toBe(project('1.1'));
});

test('so does an element pasted with a shadow', () => {
  const at = SCREEN.indexOf('  </view>');
  const button = '    <u8g2gl_button name="b" x="0" y="0" width="30" height="12" font="u8g2_font_6x10_tr" shadow="2" />\n';
  expect(after([{ start: at, end: at, text: button }])).toBe(project('1.1'));
});

test('so does an element that schema 1.1 added', () => {
  const at = SCREEN.indexOf('  </view>');
  const checkbox = '    <u8g2gl_checkbox name="c" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr" />\n';
  expect(after([{ start: at, end: at, text: checkbox }])).toBe(project('1.1'));
});

test('so does a value schema 1.1 added to an older attribute, and its other values do not', () => {
  const screen = SCREEN.replace('<u8g2gl_box name="a"', '<u8g2gl_label name="a" font="u8g2_font_6x10_tr"');
  const raised = (mode: string): string =>
    applyEdits(project('1.0'), schemaRaise(FILE, screen, attributeEdits(screen, FILE, ['a'], 'long_mode', mode), project('1.0'), manifests));
  expect(raised('wrap')).toBe(project('1.1'));
  expect(raised('scroll')).toBe(project('1.0'));
});

test("a function a screen names makes it a 1.2 one", () => {
  expect(after(screenCallbackEdits(SCREEN, FILE, 'on_open', 'start_scan'))).toBe(project('1.2'));
});

test('an attribute schema 1.0 has does not, nor the new word in a text', () => {
  expect(after(attributeEdits(SCREEN, FILE, ['a'], 'x', '5'))).toBe(project('1.0'));
  const at = SCREEN.indexOf('  </view>');
  expect(after([{ start: at, end: at, text: '    <!-- shadow="2" -->\n' }])).toBe(project('1.0'));
});

test('a project on that schema or a later one keeps its number', () => {
  const edits = attributeEdits(SCREEN, FILE, ['a'], 'draw_color', '0');
  expect(after(edits, '1.1')).toBe(project('1.1'));
  expect(after(edits, '1.7')).toBe(project('1.7'));
});

test('the canvas writes both documents, each as one stop', () => {
  const screen = new FakeModel(SCREEN);
  const main = new FakeModel(project('1.0'));
  const editor = new CanvasEditor((file) => (file === FILE ? screen : undefined), {
    alongside: (file, text, edits) => ({ model: main, edits: schemaRaise(file, text, edits, main.getValue(), manifests) }),
  });
  expect(editor.apply(FILE, (text) => attributeEdits(text, FILE, ['a'], 'draw_color', '0'))).toBe(true);
  expect(main.getValue()).toBe(project('1.1'));
  expect(screen.getValue()).toContain('draw_color="0"');
  screen.undo();
  main.undo();
  expect([screen.getValue(), main.getValue()]).toEqual([SCREEN, project('1.0')]);
});
