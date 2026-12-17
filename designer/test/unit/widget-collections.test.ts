/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/widget-collections.test.ts
 * Purpose: The `<api>` editor's Data and Static children rules on text
 *          (ui_spec §7.2): each action is a minimal edit to the manifest, a
 *          capacity prop created with a `<data>` is one edit with it, the
 *          access method is suggested from the name, and the field and arg
 *          type lists are exactly the types the validator accepts.
 * Description: A layout + C++ widget as New widget… writes it (an empty
 *              `<api>`), and one shaped like the hybrid-data and hybrid-static
 *              fixtures. Declarations made here are checked with the
 *              validator's own `<data>` and `<element>` rules.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { parseWidgetManifestFile } from '@u8g2gl/core/parser/parse-widget-manifest.js';
import { checkDataDeclarations } from '@u8g2gl/core/validator/data-rules.js';
import { checkElementDeclarations } from '@u8g2gl/core/validator/static-child-rules.js';
import type { PropType, WidgetManifest } from '@u8g2gl/core/schema/widget-manifest.js';
import {
  API_ARG_TYPES,
  API_FIELD_TYPES,
  dataEdits,
  dataRefusal,
  dataRows,
  elementAddRefusal,
  elementEdits,
  elementRows,
  singularOf,
  suggestedAccess,
  suggestedCapacityProp,
  type DataAction,
  type ElementAction,
} from '../../src/panel/widget-collections';

const FILE = 'widgets/wd_board/wd_board.xml';

/** A layout + C++ widget as New widget… writes it: an empty `<api>`. */
const STUB = ['<?xml version="1.0" encoding="UTF-8"?>', '<widget name="wd_board" extends="u8g2gl_obj">', '    <api>', '    </api>', '    <view>', '    </view>', '</widget>', ''].join('\n');

/** One with a prop, a `<data>` and an `<element>`, as the fixtures write them. */
const FULL = [
  '<widget name="wd_board" extends="u8g2gl_obj">',
  '    <api>',
  '        <prop name="max_rows" type="int" default="4" />',
  '        <prop name="title" type="string" />',
  '        <element name="column" access="add_column" help="One column.">',
  '            <arg name="width" type="int" />',
  '            <arg name="align" type="enum" values="left,right" emit="U8G2GL_ALIGN_{VALUE^^}" />',
  '        </element>',
  '        <data name="rows" access="add_row" capacity="max_rows">',
  '            <field name="text" type="string" max_len="20" />',
  '        </data>',
  '    </api>',
  '    <view>',
  '    </view>',
  '</widget>',
  '',
].join('\n');

// data, element
// The manifest after one action, and the edits it made.
function data(action: DataAction, text = FULL): string {
  return applyEdits(text, dataEdits(text, FILE, action));
}
function element(action: ElementAction, text = FULL): string {
  return applyEdits(text, elementEdits(text, FILE, action));
}

// validated
// The validator's <data> and <element> diagnostics for a manifest's text.
function validated(text: string): string[] {
  const parsed = parseWidgetManifestFile(text, FILE);
  expect(parsed.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
  const manifest = parsed.value!;
  return [...checkDataDeclarations(manifest, undefined), ...checkElementDeclarations(manifest)].map((d) => d.message);
}

test('the rows are the <api>’s <data> and <element> blocks, each with its fields or args, as written', () => {
  const cst = parseCst(FULL, FILE).cst;
  expect(dataRows(cst).map(({ range: _r, head: _h, fields, ...row }) => ({ ...row, fields: fields.map(({ range: _f, ...field }) => field) }))).toEqual([
    { name: 'rows', access: 'add_row', capacity: 'max_rows', help: undefined, fields: [{ name: 'text', type: 'string', maxLen: '20', values: undefined, help: undefined }] },
  ]);
  expect(elementRows(cst).map(({ range: _r, head: _h, args, ...row }) => ({ ...row, args: args.map(({ range: _a, ...arg }) => arg) }))).toEqual([
    {
      name: 'column',
      access: 'add_column',
      help: 'One column.',
      args: [
        { name: 'width', type: 'int', values: undefined, emit: undefined, help: undefined },
        { name: 'align', type: 'enum', values: 'left,right', emit: 'U8G2GL_ALIGN_{VALUE^^}', help: undefined },
      ],
    },
  ]);
});

test('the access method is add_ and the name made singular; the capacity prop is max_ and the name', () => {
  expect(['headlines', 'entries', 'boxes', 'matches', 'column', 'status', 'glass', 'data'].map(singularOf)).toEqual(['headline', 'entry', 'box', 'match', 'column', 'status', 'glass', 'data']);
  expect(suggestedAccess('headlines')).toBe('add_headline');
  expect(suggestedAccess(' column ')).toBe('add_column');
  expect(suggestedAccess('')).toBe('');
  expect(suggestedCapacityProp('headlines')).toBe('max_headlines');
});

test('a <data> with a new capacity prop is one edit into an empty <api>: an int prop with no setter, then the block', () => {
  const action: DataAction = { kind: 'add', name: 'headlines', access: 'add_headline', help: 'The headlines.', capacity: { kind: 'new', prop: 'max_headlines', default: '4' } };
  const edits = dataEdits(STUB, FILE, action);
  expect(edits).toHaveLength(1);
  expect(applyEdits(STUB, edits)).toBe(
    STUB.replace(
      '    <api>\n',
      '    <api>\n        <prop name="max_headlines" type="int" default="4" />\n        <data name="headlines" access="add_headline" capacity="max_headlines" help="The headlines." />\n',
    ),
  );
});

test('a <data> added with an existing prop, or none, goes after the last <data>; set, capacity and remove are minimal edits', () => {
  expect(data({ kind: 'add', name: 'alerts', access: 'add_alert', help: undefined, capacity: { kind: 'prop', prop: 'max_rows' } })).toBe(
    FULL.replace('        </data>\n', '        </data>\n        <data name="alerts" access="add_alert" capacity="max_rows" />\n'),
  );
  expect(data({ kind: 'add', name: 'alerts', access: 'add_alert', help: undefined, capacity: { kind: 'none' } })).toContain('<data name="alerts" access="add_alert" />');
  expect(data({ kind: 'set', index: 0, attribute: 'name', value: 'lines' })).toBe(FULL.replace('data name="rows"', 'data name="lines"'));
  expect(data({ kind: 'set', index: 0, attribute: 'access', value: 'add_line' })).toBe(FULL.replace('access="add_row"', 'access="add_line"'));
  expect(data({ kind: 'set', index: 0, attribute: 'help', value: 'Rows.' })).toBe(FULL.replace('capacity="max_rows">', 'capacity="max_rows" help="Rows.">'));
  // A name or access is never removed: both are required.
  expect(dataEdits(FULL, FILE, { kind: 'set', index: 0, attribute: 'access', value: undefined })).toEqual([]);
  expect(data({ kind: 'capacity', index: 0, capacity: { kind: 'none' } })).toBe(FULL.replace(' capacity="max_rows"', ''));
  // A new capacity prop for an existing block: the prop after the last prop, and the attribute, one edit.
  const edits = dataEdits(FULL, FILE, { kind: 'capacity', index: 0, capacity: { kind: 'new', prop: 'max_lines', default: '8' } });
  expect(edits).toHaveLength(1);
  expect(applyEdits(FULL, edits)).toBe(
    FULL.replace('<prop name="title" type="string" />\n', '<prop name="title" type="string" />\n        <prop name="max_lines" type="int" default="8" />\n').replace('capacity="max_rows"', 'capacity="max_lines"'),
  );
  expect(data({ kind: 'remove', index: 0 })).toBe(FULL.replace(/ {8}<data[\s\S]*<\/data>\n/, ''));
});

test('fields are added (a string of max_len 32), renamed, retyped (dropping what only the old type takes) and removed', () => {
  const added = data({ kind: 'add-field', index: 0 });
  expect(added).toBe(FULL.replace('max_len="20" />\n', 'max_len="20" />\n            <field name="field_2" type="string" max_len="32" />\n'));
  expect(data({ kind: 'set-field', index: 0, field: 0, attribute: 'name', value: 'headline' })).toBe(FULL.replace('field name="text"', 'field name="headline"'));
  expect(data({ kind: 'set-field', index: 0, field: 0, attribute: 'type', value: 'int' })).toBe(FULL.replace('type="string" max_len="20"', 'type="int"'));
  expect(data({ kind: 'set-field', index: 0, field: 0, attribute: 'max_len', value: '24' })).toBe(FULL.replace('max_len="20"', 'max_len="24"'));
  const enumField = data({ kind: 'set-field', index: 0, field: 0, attribute: 'type', value: 'enum' });
  expect(data({ kind: 'set-field', index: 0, field: 0, attribute: 'values', value: 'a,b' }, enumField)).toContain('<field name="text" type="enum" values="a,b" />');
  expect(data({ kind: 'set-field', index: 0, field: 0, attribute: 'help', value: 'Its text.' })).toContain('max_len="20" help="Its text." />');
  expect(data({ kind: 'remove-field', index: 0, field: 0 })).toBe(FULL.replace('            <field name="text" type="string" max_len="20" />\n', ''));
  // A self-closing <data> opens to take its first field.
  const bare = data({ kind: 'add', name: 'alerts', access: 'add_alert', help: undefined, capacity: { kind: 'none' } });
  expect(data({ kind: 'add-field', index: 1 }, bare)).toContain('<data name="alerts" access="add_alert">\n            <field name="field_1" type="string" max_len="32" />\n        </data>');
});

test('static child types are added after the last <element>, before any <data>; set, args and remove are minimal edits', () => {
  expect(element({ kind: 'add', name: 'cell', access: 'add_cell', help: undefined })).toBe(FULL.replace('        </element>\n', '        </element>\n        <element name="cell" access="add_cell" />\n'));
  const noElements = FULL.replace(/ {8}<element[\s\S]*<\/element>\n/, '');
  expect(element({ kind: 'add', name: 'cell', access: 'add_cell', help: 'A cell.' }, noElements)).toBe(noElements.replace('        <data name', '        <element name="cell" access="add_cell" help="A cell." />\n        <data name'));
  expect(element({ kind: 'set', index: 0, attribute: 'access', value: 'push_column' })).toBe(FULL.replace('access="add_column"', 'access="push_column"'));
  expect(element({ kind: 'set', index: 0, attribute: 'help', value: undefined })).toBe(FULL.replace(' help="One column."', ''));
  expect(element({ kind: 'add-arg', index: 0 })).toContain('emit="U8G2GL_ALIGN_{VALUE^^}" />\n            <arg name="arg_3" type="int" />\n        </element>');
  expect(element({ kind: 'set-arg', index: 0, arg: 0, attribute: 'name', value: 'span' })).toBe(FULL.replace('arg name="width"', 'arg name="span"'));
  // Off an enum, values and emit go: the validator takes them only on one.
  expect(element({ kind: 'set-arg', index: 0, arg: 1, attribute: 'type', value: 'string' })).toBe(FULL.replace('type="enum" values="left,right" emit="U8G2GL_ALIGN_{VALUE^^}"', 'type="string"'));
  expect(element({ kind: 'set-arg', index: 0, arg: 1, attribute: 'emit', value: undefined })).toBe(FULL.replace(' emit="U8G2GL_ALIGN_{VALUE^^}"', ''));
  expect(element({ kind: 'remove-arg', index: 0, arg: 0 })).toBe(FULL.replace('            <arg name="width" type="int" />\n', ''));
  expect(element({ kind: 'remove', index: 0 })).toBe(FULL.replace(/ {8}<element[\s\S]*<\/element>\n/, ''));
});

test('an add is refused for a name or access that is not an identifier, a name taken, or a capacity prop that cannot be', () => {
  const add = (name: string, capacity: Extract<DataAction, { kind: 'add' }>['capacity'], access = suggestedAccess(name)): string | undefined => dataRefusal(FULL, FILE, { kind: 'add', name, access, help: undefined, capacity });
  expect(add('', { kind: 'none' })).toBe("The <data>'s name is needed.");
  expect(add('rows', { kind: 'none' })).toBe('The widget already declares <data name="rows">.');
  expect(add('alerts', { kind: 'none' }, 'add alert')).toBe("The access method must be a C++ identifier, not 'add alert'.");
  expect(add('alerts', { kind: 'prop', prop: 'title' })).toBe("The widget has no int prop 'title' to take the capacity from.");
  expect(add('alerts', { kind: 'new', prop: 'max_rows', default: '4' })).toBe("The widget already has a prop 'max_rows': choose it, or name the new one differently.");
  expect(add('alerts', { kind: 'new', prop: 'max_alerts', default: 'four' })).toBe("The capacity's default must be a whole number, not 'four'.");
  expect(add('alerts', { kind: 'new', prop: 'max_alerts', default: '4' })).toBeUndefined();
  expect(dataRefusal(FULL, FILE, { kind: 'capacity', index: 0, capacity: { kind: 'new', prop: 'title', default: '4' } })).toContain("already has a prop 'title'");
  expect(elementAddRefusal(FULL, FILE, { kind: 'add', name: 'column', access: 'add_column', help: undefined })).toBe('The widget already declares <element name="column">.');
  expect(elementAddRefusal(FULL, FILE, { kind: 'add', name: 'class', access: 'add_class', help: undefined })).toBe("The static child's name must be a C++ identifier, not 'class'.");
});

test('the field and arg types offered are exactly those the validator accepts', () => {
  const ALL: readonly PropType[] = ['string', 'int', 'bool', 'enum', 'font', 'image', 'subject', 'style', 'color'];
  for (const type of ALL) {
    const values = type === 'enum' ? 'a,b' : undefined;
    const manifest: WidgetManifest = {
      name: 'wd_board',
      extends: 'u8g2gl_obj',
      api: {
        props: [],
        bindings: [],
        elements: [{ name: 'cell', access: 'add_cell', args: [{ name: 'a', type, ...(values === undefined ? {} : { values }) }] }],
        data: [{ name: 'rows', access: 'add_row', fields: [{ name: 'f', type, ...(values === undefined ? {} : { values }) }] }],
      },
    };
    expect(checkDataDeclarations(manifest, undefined).length === 0, `field ${type}`).toBe(API_FIELD_TYPES.includes(type));
    expect(checkElementDeclarations(manifest).length === 0, `arg ${type}`).toBe(API_ARG_TYPES.includes(type));
  }
});

test('a <data> with a new capacity prop and two fields and a static child with two args, declared from New widget…’s stub, validate clean', () => {
  let text = STUB;
  const steps: (readonly ['data', DataAction] | readonly ['element', ElementAction])[] = [
    ['data', { kind: 'add', name: 'headlines', access: 'add_headline', help: undefined, capacity: { kind: 'new', prop: 'max_headlines', default: '4' } }],
    ['data', { kind: 'add-field', index: 0 }],
    ['data', { kind: 'add-field', index: 0 }],
    ['data', { kind: 'set-field', index: 0, field: 1, attribute: 'type', value: 'int' }],
    ['element', { kind: 'add', name: 'column', access: 'add_column', help: undefined }],
    ['element', { kind: 'add-arg', index: 0 }],
    ['element', { kind: 'add-arg', index: 0 }],
    ['element', { kind: 'set-arg', index: 0, arg: 1, attribute: 'type', value: 'enum' }],
    ['element', { kind: 'set-arg', index: 0, arg: 1, attribute: 'values', value: 'left,right' }],
  ];
  for (const [table, action] of steps) {
    text = table === 'data' ? data(action as DataAction, text) : element(action as ElementAction, text);
  }
  expect(validated(text)).toEqual([]);
  expect(text).toBe(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<widget name="wd_board" extends="u8g2gl_obj">',
      '    <api>',
      '        <prop name="max_headlines" type="int" default="4" />',
      '        <element name="column" access="add_column">',
      '            <arg name="arg_1" type="int" />',
      '            <arg name="arg_2" type="enum" values="left,right" />',
      '        </element>',
      '        <data name="headlines" access="add_headline" capacity="max_headlines">',
      '            <field name="field_1" type="string" max_len="32" />',
      '            <field name="field_2" type="int" />',
      '        </data>',
      '    </api>',
      '    <view>',
      '    </view>',
      '</widget>',
      '',
    ].join('\n'),
  );
});
