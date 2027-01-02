/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/panel-commit.test.ts
 * Purpose: What a committed field writes ([UD-3], EDITOR-DESIGN §3.6): the one
 *          attribute's value in place, an attribute added in the element's own
 *          layout, the attribute removed for reset, every selected element in
 *          one list of edits, and nothing at all for a commit that changes
 *          nothing. And the int field's check as typed (ui_spec §9.2).
 * Description: `attributeEdits` on the departures screen's text, landed with
 *              the CST's `applyEdits`, and diffed line by line.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { attributeEdits, ROOT_TARGET } from '../../src/panel/commit-edits';
import { intDraftError } from '../../src/panel/field-state';

const SCREEN = 'screens/screen_departures.xml';
const TEXT = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'cli', 'test', 'fixtures', 'departures-project', SCREEN), 'utf8');

/** The lines that differ between two texts of the same line count. */
function changedLines(before: string, after: string): string[] {
  const a = before.split('\n');
  const b = after.split('\n');
  return b.filter((line, i) => line !== a[i]);
}

/** Commits through attributeEdits and lands the edits. */
function commit(names: readonly string[], attribute: string, value: string | undefined, text = TEXT): string {
  return applyEdits(text, attributeEdits(text, SCREEN, names, attribute, value));
}

test('a written attribute is rewritten in place: a one-line diff, its quote kept', () => {
  const after = commit(['row0'], 'x', '40');
  expect(changedLines(TEXT, after)).toEqual([
    '        <wd_service_list name="row0" x="40" y="0" width="224" height="16" font="u8g2_font_6x10_mr" max_rows="1">',
  ]);
});

test('an unwritten attribute is added after the last one, in the element’s own layout', () => {
  const after = commit(['row0'], 'max_cols', '4');
  expect(changedLines(TEXT, after)).toEqual([
    '        <wd_service_list name="row0" x="32" y="0" width="224" height="16" font="u8g2_font_6x10_mr" max_rows="1" max_cols="4">',
  ]);
});

test('reset removes the attribute, and a reset of an unwritten one writes nothing', () => {
  const after = commit(['sys_clock'], 'blink', undefined);
  expect(changedLines(TEXT, after)).toEqual([
    '        <u8g2gl_clock name="sys_clock" x="190" y="51" width="66" height="13" font="u8g2_font_6x10_mr" format="hh_mm_ss" bind_time="system_time" />',
  ]);
  expect(attributeEdits(TEXT, SCREEN, ['sys_clock'], 'secondary_font', undefined)).toEqual([]);
});

test('a value the element already has is no edit at all', () => {
  expect(attributeEdits(TEXT, SCREEN, ['row0'], 'x', '32')).toEqual([]);
});

test('a commit to several elements is one list of edits against one text', () => {
  const edits = attributeEdits(TEXT, SCREEN, ['row0', 'services', 'gone'], 'font', 'u8g2_font_helvR08_tr');
  expect(edits).toHaveLength(2);
  const after = applyEdits(TEXT, edits);
  expect(changedLines(TEXT, after)).toHaveLength(2);
  expect(after.match(/font="u8g2_font_helvR08_tr"/g)).toHaveLength(4);
});

test('values are encoded for their quote, so text with markup stays one attribute', () => {
  const after = commit(['plat_label'], 'text', 'A & "B"');
  expect(changedLines(TEXT, after)[0]).toContain('text="A &amp; &quot;B&quot;"');
});

test('the root target edits the screen element’s own attributes', () => {
  expect(changedLines(TEXT, commit([ROOT_TARGET], 'name', 'arrivals'))).toEqual(['<screen name="arrivals">']);
});

test('an int field accepts integers and #-expressions as typed, and refuses the rest with a reason', () => {
  expect(intDraftError('32')).toBeUndefined();
  expect(intDraftError(' -4 ')).toBeUndefined();
  expect(intDraftError('#margin + 4')).toBeUndefined();
  expect(intDraftError('#screen_width - (8 * 2)')).toBeUndefined();
  expect(intDraftError('3.5')).toMatch(/integer/);
  expect(intDraftError('abc')).toMatch(/integer/);
  expect(intDraftError('')).toMatch(/integer/);
  expect(intDraftError('2147483648')).toMatch(/int32_t/);
  // A field's own bounds are the ones that count, and a time's pass int32_t.
  expect(intDraftError('-1', { min: 0, max: 100 })).toBe('From 0 to 100.');
  expect(intDraftError('0', { min: 1 })).toBe('At least 1.');
  expect(intDraftError('4294967295', { min: 0, max: 4294967295 })).toBeUndefined();
});

test('choosing an image rewrites the size it is drawn at in the same edits, where a size is written', () => {
  const text = '<screen name="s"><view><u8g2gl_xbm name="a" x="0" width="8" height="8" src="dot" /><u8g2gl_xbm name="b" x="0" right="0" height="8" src="dot" /></view></screen>';
  expect(applyEdits(text, attributeEdits(text, 's.xml', ['a', 'b'], 'src', 'logo', { width: '16', height: '9' }))).toBe(
    '<screen name="s"><view><u8g2gl_xbm name="a" x="0" width="16" height="9" src="logo" /><u8g2gl_xbm name="b" x="0" right="0" height="9" src="logo" /></view></screen>',
  );
});

test('a binding removed takes its format with it', () => {
  const text = '<screen name="s"><view><u8g2gl_label name="a" bind_text="n" bind_text_fmt="%d" x="0" /></view></screen>';
  expect(applyEdits(text, attributeEdits(text, 's.xml', ['a'], 'bind_text', undefined, { bind_text_fmt: undefined }))).toBe(
    '<screen name="s"><view><u8g2gl_label name="a" x="0" /></view></screen>',
  );
});

test('a label’s valign is committed as one attribute, rewritten in place, and reset away', () => {
  const top = commit(['plat_num'], 'valign', 'top');
  expect(changedLines(TEXT, top)).toEqual([
    '        <u8g2gl_label name="plat_num" x="4" y="20" width="20" height="24" font="u8g2_font_helvR08_tr" align="center" bind_text="platform" valign="top" />',
  ]);
  const bottom = commit(['plat_num'], 'valign', 'bottom', top);
  expect(changedLines(TEXT, bottom)).toEqual([
    '        <u8g2gl_label name="plat_num" x="4" y="20" width="20" height="24" font="u8g2_font_helvR08_tr" align="center" bind_text="platform" valign="bottom" />',
  ]);
  expect(commit(['plat_num'], 'valign', undefined, bottom)).toBe(TEXT);
});

test('a progress bar’s border is committed as one attribute and reset away', () => {
  // The departures screen has no bar, so one is added beside plat_box first.
  const line = '        <u8g2gl_progress_bar name="bar" x="0" y="60" width="128" height="2" />';
  const withBar = TEXT.replace(/(\n {8}<u8g2gl_box name="plat_box"[^\n]*)/, `$1\n${line}`);
  const unframed = commit(['bar'], 'border', '0', withBar);
  expect(changedLines(withBar, unframed)).toEqual([
    '        <u8g2gl_progress_bar name="bar" x="0" y="60" width="128" height="2" border="0" />',
  ]);
  expect(commit(['bar'], 'border', undefined, unframed)).toBe(withBar);
});

test('what goes beside a value is written in the same stop, whether the element had it or not', () => {
  const text = '<screen name="s"><view><u8g2gl_icon_menu name="a" options="A|B" images="x|y" /></view></screen>';
  const write = (from: string, key: string, value: string, beside: Record<string, string | undefined>): string =>
    applyEdits(from, attributeEdits(from, 's.xml', ['a'], key, value, {}, beside));
  expect(write(text, 'options', 'B|A', { images: 'y|x' })).toContain('options="B|A" images="y|x"');
  expect(write(text.replace(' images="x|y"', ''), 'glyphs', 'DB', { icon_font: 'icons' })).toContain('options="A|B" glyphs="DB" icon_font="icons"');
  expect(write(text, 'options', 'C', { images: undefined })).toContain('options="C" />');
});
