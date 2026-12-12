/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/widget-api.test.ts
 * Purpose: The `<api>` editor's rules on text (ui_spec §7.2): each
 *          table action is a minimal edit to the manifest, a prop's references
 *          are found in the widget's own `<view>` and on every instance, a
 *          rename changes each file once, and a rename the project could not
 *          tell apart from another name is refused before anything is written.
 * Description: A meter whose `caption` prop shares its name with its label,
 *              used on two screens and inside another widget.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { apiEdits, apiRows, bindEdits, bindRows, planPropRename, propReferences } from '../../src/panel/widget-api';

const METER = 'widgets/wd_meter/wd_meter.xml';
const HEADER = 'widgets/wd_header/wd_header.xml';
const HOME = 'screens/screen_home.xml';
const AWAY = 'screens/screen_away.xml';

const METER_TEXT = [
  '<widget name="wd_meter">',
  '  <api>',
  '    <prop name="caption" type="string" default="Lvl" help="The label" />',
  '    <prop name="inset" type="int" default="2" />',
  '  </api>',
  '  <view>',
  '    <u8g2gl_label name="caption" right="$inset" y="0" width="20" height="10" text="$caption" />',
  '    <u8g2gl_box name="bar" x="$inset * 2" y="11" width="#parent_width - $inset" height="1" />',
  '  </view>',
  '</widget>',
  '',
].join('\n');

const TEXTS: ReadonlyMap<string, string> = new Map([
  [METER, METER_TEXT],
  [HEADER, '<widget name="wd_header">\n  <api />\n  <view>\n    <wd_meter name="gauge" x="0" y="0" width="40" height="12" inset="1" />\n  </view>\n</widget>\n'],
  [HOME, '<screen name="home">\n  <view>\n    <wd_meter name="a" x="0" y="0" width="60" height="12" caption="A" inset="3" />\n  </view>\n</screen>\n'],
  [AWAY, '<screen name="away">\n  <view>\n    <wd_meter name="b" x="0" y="0" width="60" height="12" />\n    <u8g2gl_label name="inset" x="0" y="20" width="20" height="8" text="inset" />\n  </view>\n</screen>\n'],
]);

// act
// The manifest after one table action.
function act(action: Parameters<typeof apiEdits>[2], text = METER_TEXT): string {
  return applyEdits(text, apiEdits(text, METER, action));
}

test('the rows are the <api>’s props, in order, as written', () => {
  expect(apiRows(parseCst(METER_TEXT, METER).cst).map(({ range: _range, ...row }) => row)).toEqual([
    { name: 'caption', type: 'string', default: 'Lvl', required: false, help: 'The label', values: undefined },
    { name: 'inset', type: 'int', default: '2', required: false, help: undefined, values: undefined },
  ]);
});

test('add, set, move and remove are each a minimal edit to the <api>', () => {
  const added = act({ kind: 'add' });
  expect(added).toBe(METER_TEXT.replace('    <prop name="inset" type="int" default="2" />\n', '    <prop name="inset" type="int" default="2" />\n    <prop name="prop_1" type="string" />\n'));
  expect(act({ kind: 'set', index: 1, attribute: 'default', value: '4' })).toBe(METER_TEXT.replace('type="int" default="2"', 'type="int" default="4"'));
  expect(act({ kind: 'set', index: 0, attribute: 'help', value: undefined })).toBe(METER_TEXT.replace(' help="The label"', ''));
  expect(act({ kind: 'set', index: 1, attribute: 'required', value: 'true' })).toBe(METER_TEXT.replace('default="2" />', 'default="2" required="true" />'));
  const moved = act({ kind: 'move', index: 0, by: 1 });
  expect(apiRows(parseCst(moved, METER).cst).map((row) => row.name)).toEqual(['inset', 'caption']);
  expect(act({ kind: 'remove', index: 0 })).toBe(METER_TEXT.replace('    <prop name="caption" type="string" default="Lvl" help="The label" />\n', ''));
  // An empty <api /> opens to take its first row.
  expect(act({ kind: 'add' }, '<widget name="w">\n  <api />\n  <view />\n</widget>\n')).toBe('<widget name="w">\n  <api>\n    <prop name="prop_1" type="string" />\n  </api>\n  <view />\n</widget>\n');
});

test('a prop is referred to by $name in the view, whole or in an expression, and by every instance’s attribute', () => {
  expect(propReferences(TEXTS, 'wd_meter', METER, 'inset')).toEqual([
    { file: HOME, line: 3, column: 71, kind: 'argument' },
    { file: HEADER, line: 4, column: 63, kind: 'argument' },
    { file: METER, line: 7, column: 34, kind: 'reference' },
    { file: METER, line: 8, column: 28, kind: 'reference' },
    { file: METER, line: 8, column: 50, kind: 'reference' },
  ]);
  // The screen's own element named inset is not a reference to the prop.
  expect(propReferences(TEXTS, 'wd_meter', METER, 'inset').some((reference) => reference.file === AWAY)).toBe(false);
});

test('a rename changes the declaration, every $name and every instance, one set of edits per file', () => {
  const plan = planPropRename(TEXTS, 'wd_meter', METER, 'inset', 'pad', new Set(['caption', 'inset', 'name', 'x', 'y', 'width', 'height']));
  expect(plan.ok).toBe(true);
  if (!plan.ok) return;
  expect(plan.files.map((part) => part.file)).toEqual([METER, HOME, HEADER]);
  const after = new Map(plan.files.map((part) => [part.file, applyEdits(TEXTS.get(part.file)!, part.edits)]));
  expect(after.get(METER)).toBe(
    METER_TEXT.replace('name="inset"', 'name="pad"').replace('right="$inset"', 'right="$pad"').replace('x="$inset * 2"', 'x="$pad * 2"').replace('#parent_width - $inset', '#parent_width - $pad'),
  );
  expect(after.get(HOME)).toContain('caption="A" pad="3"');
  expect(after.get(HEADER)).toContain('height="12" pad="1"');
  // `$caption` is untouched by renaming inset, and a longer name is not a reference.
  expect(after.get(METER)).toContain('text="$caption"');
});

test('a rename is refused for a forbidden name, a name the widget already takes, or an unreadable file', () => {
  const taken = new Set(['caption', 'inset', 'name', 'x']);
  expect(planPropRename(TEXTS, 'wd_meter', METER, 'inset', 'Bad Name', taken)).toMatchObject({ ok: false, reason: expect.stringContaining('[a-z][a-z0-9_]*') });
  expect(planPropRename(TEXTS, 'wd_meter', METER, 'inset', 'caption', taken)).toMatchObject({ ok: false, reason: expect.stringContaining('already takes an attribute called caption') });
  expect(planPropRename(TEXTS, 'wd_meter', METER, 'inset', 'x', taken)).toMatchObject({ ok: false });
  const broken = new Map(TEXTS);
  broken.set(HOME, '<screen name="home"><view><wd_meter inset="3"</view></screen>');
  expect(planPropRename(broken, 'wd_meter', METER, 'inset', 'pad', taken)).toMatchObject({ ok: false, reason: expect.stringContaining(`${HOME} is not well-formed`) });
});

// --- <bind> declarations (§13.1) ---

const HYBRID = 'widgets/wd_gauge/wd_gauge.xml';
const HYBRID_TEXT = [
  '<widget name="wd_gauge" extends="u8g2gl_obj">',
  '  <api>',
  '    <prop name="level" type="int" default="0" setter="set_level" />',
  '    <prop name="online" type="bool" default="true" setter="set_online" />',
  '    <bind name="bind_level" type="int" prop="level" />',
  '  </api>',
  '  <view />',
  '</widget>',
  '',
].join('\n');

// bindAct
// The manifest after one binds-table action.
function bindAct(action: Parameters<typeof bindEdits>[2], text = HYBRID_TEXT): string {
  return applyEdits(text, bindEdits(text, HYBRID, action));
}

test('the bind rows are the <api>’s binds, in order, as written', () => {
  expect(bindRows(parseCst(HYBRID_TEXT, HYBRID).cst).map(({ range: _range, ...row }) => row)).toEqual([{ name: 'bind_level', type: 'int', setter: undefined, prop: 'level' }]);
  expect(bindRows(parseCst(METER_TEXT, METER).cst)).toEqual([]);
});

test('add writes a prop= bind named after its prop, typed as it, after the last bind', () => {
  expect(bindAct({ kind: 'add', prop: 'online' })).toBe(
    HYBRID_TEXT.replace('prop="level" />\n', 'prop="level" />\n    <bind name="bind_online" type="bool" prop="online" />\n'),
  );
  // A second bind of the same prop takes the next free name.
  expect(bindAct({ kind: 'add', prop: 'level' })).toContain('<bind name="bind_level_2" type="int" prop="level" />');
  // A setter bind, after the last prop when there is no bind.
  expect(bindAct({ kind: 'add', prop: undefined }, METER_TEXT)).toBe(
    METER_TEXT.replace('default="2" />\n', 'default="2" />\n    <bind name="bind_1" type="int" setter="bind_1" />\n'),
  );
});

test('name, type, target and remove are each a minimal edit; a prop target takes its prop’s type', () => {
  expect(bindAct({ kind: 'set', index: 0, attribute: 'name', value: 'bind_lvl' })).toBe(HYBRID_TEXT.replace('name="bind_level"', 'name="bind_lvl"'));
  expect(bindAct({ kind: 'set', index: 0, attribute: 'type', value: 'string' })).toBe(HYBRID_TEXT.replace('type="int" prop', 'type="string" prop'));
  expect(bindAct({ kind: 'target', index: 0, mode: 'prop', value: 'online' })).toBe(HYBRID_TEXT.replace('type="int" prop="level"', 'type="bool" prop="online"'));
  const setter = bindAct({ kind: 'target', index: 0, mode: 'setter', value: 'bind_level' });
  expect(setter).toBe(HYBRID_TEXT.replace('prop="level"', 'setter="bind_level"'));
  // And back: the setter goes and the prop comes.
  expect(bindAct({ kind: 'target', index: 0, mode: 'prop', value: 'level' }, setter)).toBe(HYBRID_TEXT);
  expect(bindAct({ kind: 'remove', index: 0 })).toBe(HYBRID_TEXT.replace('    <bind name="bind_level" type="int" prop="level" />\n', ''));
});
