/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/flag-conditions.test.ts
 * Purpose: The Conditions table's rules on text (design_spec §8.4): the
 *          conditions are read in order; each action is the smallest edit,
 *          writing what the hand-written form would; only the variants a
 *          subject's type takes are offered, an enum's values and a bool's
 *          true/false by name; and a new subject moves a variant or a
 *          reference it does not take to one it does.
 * Description: An icon with one condition on an int subject, in a screen.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { flagConditionEdits, flagConditions, refValuesFor, variantsFor, type FlagSubject } from '../../src/panel/flag-conditions';
import { namedCstElements } from '../../src/panel/element-facts';

const FILE = 'screens/screen_home.xml';
const TEXT = [
  '<screen name="home">',
  '  <view>',
  '    <u8g2gl_label name="status" x="0" y="0" width="60" height="10" text="Rain">',
  '      <bind_flag_if_gt subject="level" ref_value="3" flag="hidden" />',
  '    </u8g2gl_label>',
  '    <u8g2gl_box name="bare" x="0" y="20" width="10" height="10" />',
  '  </view>',
  '</screen>',
  '',
].join('\n');

const LEVEL: FlagSubject = { name: 'level', type: 'int' };
const LINK: FlagSubject = { name: 'link_up', type: 'bool' };
const WEATHER: FlagSubject = { name: 'weather', type: 'int', values: ['none', 'clear', 'rain'] };

// act
// The text after one action on an element.
function act(action: Parameters<typeof flagConditionEdits>[3], name = 'status', text = TEXT): string {
  return applyEdits(text, flagConditionEdits(text, FILE, name, action));
}

// rows
// An element's conditions, without their ranges.
function rows(text: string, name = 'status'): unknown[] {
  const element = namedCstElements(parseCst(text, FILE).cst).get(name)!;
  return flagConditions(element).map(({ range: _range, ...row }) => row);
}

test('the conditions are read in document order, as written', () => {
  expect(rows(TEXT)).toEqual([{ variant: 'gt', subject: 'level', refValue: '3', flag: 'hidden' }]);
  expect(rows(TEXT, 'bare')).toEqual([]);
});

test('add writes the hand-written form after the last condition, opening a bare element', () => {
  expect(act({ kind: 'add', subject: WEATHER })).toBe(
    TEXT.replace(
      '      <bind_flag_if_gt subject="level" ref_value="3" flag="hidden" />\n',
      '      <bind_flag_if_gt subject="level" ref_value="3" flag="hidden" />\n      <bind_flag_if_eq subject="weather" ref_value="none" flag="hidden" />\n',
    ),
  );
  const opened = act({ kind: 'add', subject: LINK }, 'bare');
  expect(opened).toContain('<u8g2gl_box name="bare" x="0" y="20" width="10" height="10">\n      <bind_flag_if_eq subject="link_up" ref_value="true" flag="hidden" />\n    </u8g2gl_box>');
  expect(rows(opened, 'bare')).toEqual([{ variant: 'eq', subject: 'link_up', refValue: 'true', flag: 'hidden' }]);
});

test('variant, reference, flag and remove are each a minimal edit', () => {
  expect(act({ kind: 'variant', row: 0, variant: 'not_eq' })).toBe(TEXT.replace('bind_flag_if_gt', 'bind_flag_if_not_eq'));
  expect(act({ kind: 'variant', row: 0, variant: 'gt' })).toBe(TEXT);
  expect(act({ kind: 'ref_value', row: 0, value: '5' })).toBe(TEXT.replace('ref_value="3"', 'ref_value="5"'));
  expect(act({ kind: 'flag', row: 0, flag: 'disabled' })).toBe(TEXT.replace('flag="hidden"', 'flag="disabled"'));
  expect(act({ kind: 'remove', row: 0 })).toBe(TEXT.replace('      <bind_flag_if_gt subject="level" ref_value="3" flag="hidden" />\n', ''));
  // A row the text no longer has changes nothing.
  expect(act({ kind: 'remove', row: 3 })).toBe(TEXT);
});

test('a new subject keeps what it takes and moves what it does not', () => {
  // An enum takes gt and an integer reference, so only the subject changes.
  expect(act({ kind: 'subject', row: 0, subject: WEATHER })).toBe(TEXT.replace('subject="level"', 'subject="weather"'));
  // A bool takes neither gt nor 3: the row becomes eq true.
  const bool = act({ kind: 'subject', row: 0, subject: LINK });
  expect(rows(bool)).toEqual([{ variant: 'eq', subject: 'link_up', refValue: 'true', flag: 'hidden' }]);
  // An enum value name moving to an int subject is reset to 0.
  const named = act({ kind: 'ref_value', row: 0, value: 'rain' }, 'status', act({ kind: 'subject', row: 0, subject: WEATHER }));
  expect(rows(act({ kind: 'subject', row: 0, subject: LEVEL }, 'status', named))).toEqual([{ variant: 'gt', subject: 'level', refValue: '0', flag: 'hidden' }]);
});

test('only the variants a subject’s type takes are offered, and its references by name', () => {
  expect(variantsFor(LEVEL)).toEqual(['eq', 'not_eq', 'gt', 'lt']);
  expect(variantsFor(WEATHER)).toEqual(['eq', 'not_eq', 'gt', 'lt']);
  expect(variantsFor(LINK)).toEqual(['eq', 'not_eq']);
  expect(variantsFor({ name: 'title', type: 'string' })).toEqual([]);
  expect(variantsFor(undefined)).toEqual(['eq', 'not_eq', 'gt', 'lt']);
  expect(refValuesFor(WEATHER)).toEqual(['none', 'clear', 'rain']);
  expect(refValuesFor(LINK)).toEqual(['true', 'false']);
  expect(refValuesFor(LEVEL)).toEqual([]);
});
