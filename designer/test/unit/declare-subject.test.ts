/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/declare-subject.test.ts
 * Purpose: *Declare a subject…* ([FD-5], U-1 WO3) on text: the name it
 *          suggests, every declaration it refuses before writing, the types a
 *          binding is offered, a string's RAM cost in words, and the
 *          globals.xml text it writes — with `<subjects>`, without it, and
 *          with no globals.xml at all — which then validates with the binding
 *          in place.
 * Description: The validation check is the live pipeline's, on a one-screen
 *              project whose label is bound to the new subject.
 */

import { expect, test } from '@playwright/test';
import { EMPTY_GLOBALS } from '../../src/forms/globals-file';
import { checkDeclaration, declarableTypes, declaredNames, stringCostText, suggestSubjectName, withSubject } from '../../src/panel/declare-subject';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';

const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const FONTS_ONLY = '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_tr" />\n  </fonts>\n</globals>\n';
const WITH_SUBJECTS =
  '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <subjects>\n    <int name="count" value="3" />\n    <!-- the station -->\n    <string name="station" max_len="20" />\n  </subjects>\n' +
  '  <styles>\n    <style name="title" />\n  </styles>\n</globals>\n';
const ALL = ['int', 'string', 'bool', 'time'];

// accepted
// A declaration checkDeclaration() accepts, or a failure naming its reason.
function accepted(check: ReturnType<typeof checkDeclaration>): Extract<ReturnType<typeof checkDeclaration>, { ok: true }> {
  if (!check.ok) throw new Error(check.reason);
  return check;
}

test('the name is the element’s and the field’s, bind_ dropped: label_1 and bind_text give label_1_text', () => {
  expect(suggestSubjectName('label_1', 'bind_text', new Map())).toBe('label_1_text');
  expect(suggestSubjectName('knob', 'position', new Map())).toBe('knob_position');
  // Several elements, or none named: the field alone.
  expect(suggestSubjectName(undefined, 'bind_value', new Map())).toBe('value');
});

test('the suggested name passes §13.4’s rule and is free in globals.xml, numbered past what is declared', () => {
  const taken = declaredNames(WITH_SUBJECTS);
  expect(suggestSubjectName('count', 'bind_text', new Map([['count_text', 'int']]))).toBe('count_text_2');
  expect(suggestSubjectName('count', 'bind_text', new Map([['count_text', 'int'], ['count_text_2', 'string']]))).toBe('count_text_3');
  // Upper case and other characters made lower case and `_`, runs collapsed.
  expect(suggestSubjectName('Plat-Label', 'bind_text', taken)).toBe('plat_label_text');
  // A name §13.4 would refuse — a C++ keyword, a leading digit — is prefixed.
  expect(suggestSubjectName(undefined, 'delete', taken)).toBe('subject_delete');
  expect(suggestSubjectName('1st', 'bind_text', taken)).toBe('subject_1st_text');
  // A name globals.xml gives anything, a style here, is not free.
  expect(suggestSubjectName(undefined, 'title', taken)).toBe('title_2');
  for (const name of ['label_1_text', 'subject_delete', 'subject_1st_text', 'title_2']) {
    expect(checkDeclaration({ name, type: 'int', maxLen: '32' }, ['int'], taken).ok).toBe(true);
  }
});

test('every name globals.xml declares is read, with its tag; a missing file declares none', () => {
  expect([...declaredNames(WITH_SUBJECTS)]).toEqual([
    ['count', 'int'],
    ['station', 'string'],
    ['title', 'style'],
  ]);
  expect(declaredNames(FONTS_ONLY).get('u8g2_font_6x10_tr')).toBe('builtin');
  expect(declaredNames(undefined).size).toBe(0);
});

test('a declaration is refused, naming why, before anything is written', () => {
  const taken = declaredNames(WITH_SUBJECTS);
  const reason = (name: string, type = 'string', maxLen = '32', types = ALL): string | undefined => {
    const check = checkDeclaration({ name, type, maxLen }, types, taken);
    return check.ok ? undefined : check.reason;
  };
  expect(reason('')).toBe('A subject needs a name.');
  expect(reason('  ')).toBe('A subject needs a name.');
  // §13.4: the validator's own words.
  expect(reason('Station')).toContain("Invalid name 'Station' for subject");
  expect(reason('a__b')).toContain('double underscores');
  expect(reason('class')).toContain('C++ reserved keyword');
  // A name globals.xml declares, a subject or anything else.
  expect(reason('station')).toBe("globals.xml already declares 'station' (a <string>).");
  expect(reason('title')).toBe("globals.xml already declares 'title' (a <style>).");
  // A type the binding does not take.
  expect(reason('fresh', 'bool', '32', ['int', 'string'])).toBe('This binding does not take a bool subject.');
  // A string's max_len: a whole number, at least 1.
  for (const bad of ['', 'ten', '-1', '0', '1.5']) expect(reason('fresh', 'string', bad)).toBe('max_len must be a whole number of bytes, at least 1.');
  // max_len is a string's only: any other type ignores it.
  expect(reason('fresh', 'int', 'ten')).toBeUndefined();
  expect(reason(' fresh ')).toBeUndefined();
});

test('the types offered are the binding’s own, as the vocabulary declares subjects; never the enum', () => {
  expect(declarableTypes(['string', 'int'])).toEqual(['string', 'int']);
  expect(declarableTypes(['bool'])).toEqual(['bool']);
  // A subject prop that names no type takes any of them.
  expect(declarableTypes([])).toEqual([...ALL, 'series']);
  // A type the vocabulary has no subject for is not offered.
  expect(declarableTypes(['enum', 'int'])).toEqual(['int']);
});

test('a string’s max_len shows what its buffer costs, as the globals.xml form says it', () => {
  expect(stringCostText('32')).toBe('33 bytes of RAM: max_len bytes and the terminator');
  expect(stringCostText(' 8 ')).toBe('9 bytes of RAM: max_len bytes and the terminator');
  expect(stringCostText('8x')).toBeUndefined();
  expect(stringCostText('')).toBeUndefined();
});

test('globals.xml with no <subjects> gains one holding the subject, where the form puts it; the default max_len is not written', () => {
  const check = accepted(checkDeclaration({ name: 'label_1_text', type: 'string', maxLen: '32' }, ALL, declaredNames(FONTS_ONLY)));
  expect(withSubject(FONTS_ONLY, check)).toBe(
    '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <subjects>\n    <string name="label_1_text" />\n  </subjects>\n  <fonts>\n    <builtin name="u8g2_font_6x10_tr" />\n  </fonts>\n</globals>\n',
  );
});

test('globals.xml with subjects gains the new one last, a chosen max_len written; the others, and the comment, are untouched', () => {
  const check = accepted(checkDeclaration({ name: 'label_1_text', type: 'string', maxLen: '12' }, ALL, declaredNames(WITH_SUBJECTS)));
  const text = withSubject(WITH_SUBJECTS, check);
  expect(text).toBe(WITH_SUBJECTS.replace('    <string name="station" max_len="20" />\n', '    <string name="station" max_len="20" />\n    <string name="label_1_text" max_len="12" />\n'));
  const int = accepted(checkDeclaration({ name: 'level', type: 'int', maxLen: 'ignored' }, ALL, declaredNames(WITH_SUBJECTS)));
  expect(withSubject(WITH_SUBJECTS, int)).toContain('    <string name="station" max_len="20" />\n    <int name="level" />\n  </subjects>');
});

test('no globals.xml: the subject is written on the empty file, as the form’s first add writes it', () => {
  const check = accepted(checkDeclaration({ name: 'label_1_text', type: 'string', maxLen: '32' }, ALL, declaredNames(undefined)));
  expect(withSubject(undefined, check)).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <subjects>\n    <string name="label_1_text" />\n  </subjects>\n</globals>\n');
  expect(withSubject(undefined, check)).toBe(withSubject(EMPTY_GLOBALS, check));
  // Unreadable text takes nothing.
  expect(withSubject('<globals>\n  <subjects>\n', check)).toBeUndefined();
});

test('the declaration and the binding together validate: the label draws from the new subject with no error', () => {
  const check = accepted(checkDeclaration({ name: 'label_1_text', type: 'string', maxLen: '32' }, ALL, declaredNames(FONTS_ONLY)));
  const globals = withSubject(FONTS_ONLY, check);
  if (globals === undefined) throw new Error('not written');
  const texts = new Map([
    ['u8g2gl.xml', '<u8g2gl schema="1.0" name="n" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n  </targets>\n</u8g2gl>\n'],
    ['globals.xml', globals],
    ['screens/screen_main.xml', '<screen name="main">\n  <view>\n    <u8g2gl_label name="label_1" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tr" bind_text="label_1_text" />\n  </view>\n</screen>\n'],
  ]);
  const result = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: 'screens/screen_main.xml' });
  expect(result.errors, JSON.stringify(result.diagnostics)).toBe(0);
});
