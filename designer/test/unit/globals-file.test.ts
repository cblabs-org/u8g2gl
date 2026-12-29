/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/globals-file.test.ts
 * Purpose: A project with no globals.xml, on text: what a new one holds
 *          (the root alone, which validates), that its form offers every
 *          list to add to, that each add the form or the Fonts view makes —
 *          font, subject, style, constant, image — lands on it as globals.xml
 *          holding just that entry, and that the file is created only when
 *          missing, never over one, and not on a failed write.
 * Description: The form's own edit (`formEdit`) applied to `EMPTY_GLOBALS`,
 *              the text a missing globals.xml reads as; the documents are a
 *              stand-in recording what `create()` is asked to write.
 */

import { expect, test } from '@playwright/test';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import type { SaveOutcome } from '../../src/documents/project-documents';
import { formEdit } from '../../src/forms/form-edits';
import { EMPTY_GLOBALS, ensureGlobals, globalsMissing, globalsText, listOfKind, withBuiltinFont } from '../../src/forms/globals-file';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { Observable } from '../../src/state/observable';

const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const SCREEN = 'screens/screen_main.xml';
const PROJECT = new Map([
  ['u8g2gl.xml', '<u8g2gl schema="1.0" name="n" version="1.0.0">\n    <targets>\n        <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n    </targets>\n</u8g2gl>\n'],
  [SCREEN, '<screen name="main">\n    <view>\n    </view>\n</screen>\n'],
]);

/** The errors of the project with `globals` as its globals.xml. */
function errors(globals: string): string[] {
  const texts = new Map([...PROJECT, ['globals.xml', globals]]);
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN })
    .diagnostics.filter((d) => d.severity === 'error')
    .map((d) => `${d.code} ${d.message}`);
}

/** EMPTY_GLOBALS with one item of a kind added through the form's own edit. */
function added(itemKind: string, values: Readonly<Record<string, string>>): string {
  const list = listOfKind(EMPTY_GLOBALS, itemKind);
  if (list === undefined) throw new Error(`no list holds ${itemKind}`);
  const result = formEdit('globals.xml', EMPTY_GLOBALS, { kind: 'add', list: list.key, itemKind, values });
  expect(result.refused).toBeUndefined();
  return applyEdits(EMPTY_GLOBALS, result.edits);
}

test('a new globals.xml is the root alone, in the house style, and validates', () => {
  expect(EMPTY_GLOBALS).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  expect(errors(EMPTY_GLOBALS)).toEqual([]);
  // A missing file reads as one; a present one as itself.
  expect(globalsText(undefined)).toBe(EMPTY_GLOBALS);
  expect(globalsText('<globals />\n')).toBe('<globals />\n');
});

test('each add the form or the Fonts view makes lands as globals.xml holding just that entry', () => {
  expect(added('font-builtin', { name: 'u8g2_font_6x10_tr' })).toBe(
    '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_tr" />\n  </fonts>\n</globals>\n',
  );
  expect(withBuiltinFont(undefined, 'u8g2_font_6x10_tr')).toBe(added('font-builtin', { name: 'u8g2_font_6x10_tr' }));
  // A subject, a style, a constant, an image: each the only entry, under its own container.
  for (const [kind, container] of [
    ['subject-string', 'subjects'],
    ['style', 'styles'],
    ['const-int', 'consts'],
    ['image-xbm', 'images'],
  ] as const) {
    const lines = added(kind, {}).split('\n');
    expect(lines.slice(0, 3)).toEqual(['<?xml version="1.0" encoding="UTF-8"?>', '<globals>', `  <${container}>`]);
    expect(lines.slice(-3)).toEqual([`  </${container}>`, '</globals>', '']);
    // One entry, nothing else.
    expect(lines.length, lines.join('\n')).toBe(7);
  }
  // The subject is a real one the project then declares, with no error.
  expect(errors(added('subject-string', {}))).toEqual([]);
});

test('withBuiltinFont adds to a globals.xml that exists, and refuses text that cannot be read', () => {
  const existing = '<globals>\n    <subjects>\n        <string name="s" max_len="8" />\n    </subjects>\n</globals>\n';
  const text = withBuiltinFont(existing, 'u8g2_font_6x10_tr');
  expect(text).toContain('<builtin name="u8g2_font_6x10_tr" />');
  expect(text).toContain('<string name="s" max_len="8" />');
  expect(withBuiltinFont('<globals>\n  <fonts', 'u8g2_font_6x10_tr')).toBeUndefined();
});

test('globals.xml is created only when missing, as EMPTY_GLOBALS, and never on a failed write', async () => {
  const writes: [string, string][] = [];
  const documents = (files: string[], outcome: SaveOutcome = 'saved') => ({
    files: new Observable<readonly string[]>(files),
    textOf: (path: string) => (files.includes(path) ? '<globals />' : undefined),
    create: async (path: string, text: string): Promise<SaveOutcome> => {
      writes.push([path, text]);
      return outcome;
    },
  });
  const present = documents(['u8g2gl.xml', 'globals.xml']);
  expect(globalsMissing(present)).toBe(false);
  expect(await ensureGlobals(present)).toBe(true);
  expect(writes).toEqual([]);
  const missing = documents(['u8g2gl.xml']);
  expect(globalsMissing(missing)).toBe(true);
  expect(await ensureGlobals(missing)).toBe(true);
  expect(writes).toEqual([['globals.xml', EMPTY_GLOBALS]]);
  // A write the server refuses (one there after all, or a failure) is not "created".
  expect(await ensureGlobals(documents(['u8g2gl.xml'], 'conflict'))).toBe(false);
  expect(await ensureGlobals(documents(['u8g2gl.xml'], 'failed'))).toBe(false);
});
