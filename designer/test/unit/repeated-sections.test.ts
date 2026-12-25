/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/repeated-sections.test.ts
 * Purpose: A section written twice, in the designer: the Problems panel shows
 *          the one error the CLI gives, and none of the designer's own edits
 *          writes a second section, which would now stop a build.
 * Description: The text pipeline on a project whose globals.xml has two
 *              `<subjects>`, then each kind of edit that can create a section,
 *              made once where it is missing and again where it is there.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { parseGlobalsFile, parseProjectFile, parseScreenFile } from '@u8g2gl/core/parser/index.js';
import { formEdit, type FormChange } from '../../src/forms/form-edits';
import { EMPTY_GLOBALS, listOfKind } from '../../src/forms/globals-file';
import { focusRingEdits } from '../../src/panel/focus-ring';
import { toProblemRows } from '../../src/pipeline/diagnostics';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';

const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const SCREEN = 'screens/screen_main.xml';
const PROJECT = '<u8g2gl schema="0.7" name="n" version="1.0.0">\n  <targets>\n    <target name="host" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />\n  </targets>\n</u8g2gl>\n';

/** How many elements of a tag are directly inside the root. */
function count(text: string, tag: string): number {
  return parseCst(text, 'x.xml').cst.root?.children.filter((child) => child.kind === 'element' && child.name === tag).length ?? 0;
}

/** A form change, landed. */
function change(file: 'u8g2gl.xml' | 'globals.xml', text: string, what: FormChange): string {
  return applyEdits(text, formEdit(file, text, what).edits);
}

test('two <subjects> are one row in Problems, and what refers to either is not reported', () => {
  const label = (name: string, y: number): string =>
    `<u8g2gl_label name="l_${name}" x="0" y="${y}" width="60" height="12" font="u8g2_font_6x10_tr" bind_text="${name}" />`;
  const texts = new Map([
    ['u8g2gl.xml', PROJECT],
    ['globals.xml', '<globals>\n  <subjects><string name="a" /></subjects>\n  <fonts><builtin name="u8g2_font_6x10_tr" /></fonts>\n  <subjects><string name="b" /></subjects>\n</globals>\n'],
    [SCREEN, `<screen name="main">\n<view>\n${label('a', 0)}\n${label('b', 20)}\n</view>\n</screen>\n`],
  ]);
  const { diagnostics } = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
  expect(toProblemRows(diagnostics).map(({ code, severity, file, line, column }) => ({ code, severity, file, line, column }))).toEqual([
    { code: 'U8G2GL_DUPLICATE_SECTION', severity: 'error', file: 'globals.xml', line: 4, column: 3 },
  ]);
});

test('adding two of each thing globals.xml holds writes its section once', () => {
  let text = EMPTY_GLOBALS;
  const kinds = [
    ['const-int', 'consts'],
    ['subject-int', 'subjects'],
    ['style', 'styles'],
    ['font-builtin', 'fonts'],
    ['image-xbm', 'images'],
  ] as const;
  for (const [itemKind, section] of [...kinds, ...kinds]) {
    text = change('globals.xml', text, { kind: 'add', list: listOfKind(text, itemKind)?.key ?? '', itemKind });
    expect(count(text, section), text).toBe(1);
  }
  // An empty section, or one whose last item was removed, is used again too.
  const emptied = change('globals.xml', '<globals>\n  <subjects>\n  </subjects>\n</globals>\n', { kind: 'add', list: 'globals.xml>subjects', itemKind: 'subject-int' });
  expect(count(emptied, 'subjects')).toBe(1);
  expect(parseGlobalsFile(text, 'globals.xml').diagnostics.filter((d) => d.code === 'U8G2GL_DUPLICATE_SECTION')).toEqual([]);
});

test('setting each value of <output> and <display> writes each element once', () => {
  let text = PROJECT.replace(' setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C"', '');
  const target = 'u8g2gl.xml>targets#0>display|display/';
  for (const [field, value] of [
    ['u8g2gl.xml>output|output/dir', 'out'],
    ['u8g2gl.xml>output|output/prefix', 'ui_'],
    [`${target}setup`, 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C'],
    [`${target}rotation`, '180'],
  ] as const) {
    text = change('u8g2gl.xml', text, { kind: 'set', field, value });
  }
  const parsed = parseProjectFile(text, 'u8g2gl.xml');
  expect(parsed.diagnostics).toEqual([]);
  expect(parsed.value).toMatchObject({ output: { dir: 'out', prefix: 'ui_' }, targets: [{ rotation: '180' }] });
});

test('adding to a focus ring uses the one there is, in the view or under the screen', () => {
  const view = '<view>\n    <u8g2gl_label name="a" />\n    <u8g2gl_label name="b" />\n  </view>';
  for (const start of [`<screen name="main">\n  ${view}\n</screen>\n`, `<screen name="main">\n  <focus_ring>\n  </focus_ring>\n  ${view}\n</screen>\n`]) {
    let text = start;
    for (const name of ['a', 'b']) {
      text = applyEdits(text, focusRingEdits(text, SCREEN, { kind: 'add', name }));
    }
    const parsed = parseScreenFile(text, SCREEN);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.value?.view.focusRing?.entries.map((entry) => entry.name)).toEqual(['a', 'b']);
  }
});
