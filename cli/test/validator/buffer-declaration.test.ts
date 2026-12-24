/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/buffer-declaration.test.ts
 * Purpose: Schema 0.7's `<buffer>` on `<api>` (design_spec §9.7), from what an
 *          author writes to the diagnostic they get. The parser keeps every
 *          attribute as written and located and refuses one it does not read
 *          or a child; the schema pass holds each rule at the attribute at
 *          fault and refuses the block in a 0.4–0.6 project; and an instance
 *          whose factor has no value is refused by generate, at the instance.
 * Description: Parser cases build manifests from XML strings. Validator cases
 *              start from the `valid` fixture and add one project widget, as
 *              data-declaration.test.ts does, so each assertion is about the
 *              rule under test and nothing else.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkProject, type ProjectModel } from '../../src/core/generator/check-project.js';
import { generate } from '../../src/core/generator/index.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import {
  parseGlobalsFile,
  parseProjectFile,
  parseScreenFile,
  parseWidgetManifestFile,
} from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import { bufferFactorsOf, type WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const validDir = resolve(__dirname, 'fixtures', 'valid');
const read = (relative: string): string => readFileSync(resolve(validDir, relative), 'utf-8');

const FILE = 'widgets/wd_grid/wd_grid.xml';

/** Parses a manifest, returning it with the parser's diagnostics. */
function parsed(xml: string): { manifest: WidgetManifest | undefined; diagnostics: readonly Diagnostic[] } {
  const result = parseWidgetManifestFile(xml, FILE);
  return { manifest: result.value, diagnostics: result.diagnostics };
}

/** Parses a manifest that must parse cleanly. */
function manifestOf(xml: string): WidgetManifest {
  const { manifest, diagnostics } = parsed(xml);
  expect(diagnostics).toEqual([]);
  if (manifest === undefined) throw new Error(`${FILE} did not parse`);
  return manifest;
}

/** A classed project widget with two int props and a string prop, then `body` inside `<api>`. */
function grid(body: string, root = '<widget name="wd_grid" extends="u8g2gl_obj">'): string {
  return (
    `${root}\n` +
    `  <api>\n` +
    `    <prop name="columns" type="int" default="8" />\n` +
    `    <prop name="rows" type="int" default="3" />\n` +
    `    <prop name="title" type="string" />\n` +
    `${body}\n` +
    `  </api>\n` +
    `</widget>\n`
  );
}

/** The `valid` fixture at `schema`, with `extra` as project manifests. */
function projectWith(schema: string, extra: readonly WidgetManifest[]): ValidateInput {
  const project = parseProjectFile(read('u8g2gl.xml'), 'u8g2gl.xml').value!;
  const component = manifestOf(read('widgets/status_bar/status_bar.xml'));
  const badge = manifestOf(read('widgets/wd_badge/wd_badge.xml'));
  return {
    project: { ...project, schema },
    globals: parseGlobalsFile(read('globals.xml'), 'globals.xml').value!,
    screens: [parseScreenFile(read('screens/screen_home.xml'), 'screens/screen_home.xml').value!],
    manifests: buildManifestRegistry({
      framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests,
      project: [component, badge, ...extra],
    }),
    catalogue: CATALOGUE,
  };
}

/** The diagnostics a run reports for the widget under test's file. */
function diagnosticsOf(xml: string, schema = '0.7'): Diagnostic[] {
  return validate(projectWith(schema, [manifestOf(xml)])).diagnostics.filter((d) => d.file === FILE);
}

/** The one diagnostic a run reports for the file, asserting there is exactly one. */
function onlyDiagnostic(xml: string, schema = '0.7'): Diagnostic {
  const found = diagnosticsOf(xml, schema);
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe('parsing <buffer> in <api>', () => {
  it('reads each buffer in order, as written, with where each attribute starts', () => {
    const manifest = manifestOf(
      grid('    <buffer name="cells" bytes="columns*rows" help="One per cell." />\n    <buffer name="line" bytes="columns" />'),
    );
    const [cells, line] = manifest.api.buffers ?? [];
    expect(cells).toMatchObject({ name: 'cells', bytes: 'columns*rows', help: 'One per cell.' });
    expect(cells?.loc).toMatchObject({ line: 6, column: 5 });
    expect(cells?.attributeLocs?.['bytes']?.value).toMatchObject({ line: 6 });
    expect(line).toMatchObject({ name: 'line', bytes: 'columns' });
    expect(line).not.toHaveProperty('help');
  });

  it('gives a manifest with no <buffer> no buffers to declare', () => {
    expect(manifestOf(grid('')).api.buffers ?? []).toEqual([]);
  });

  it('refuses a <buffer> with no name, at the element', () => {
    const { diagnostics } = parsed(grid('    <buffer bytes="8" />'));
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({ code: DIAGNOSTIC_CODES.MISSING_REQUIRED, line: 6 });
  });

  it('refuses an attribute it does not read', () => {
    const { diagnostics } = parsed(grid('    <buffer name="cells" bytes="8" size="8" />'));
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.offendingText).toContain('size');
  });

  it('refuses a child: a <buffer> has none', () => {
    const { diagnostics } = parsed(grid('    <buffer name="cells" bytes="8">\n      <field name="x" type="int" />\n    </buffer>'));
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({ code: DIAGNOSTIC_CODES.MALFORMED_XML, line: 7, offendingText: 'field' });
  });
});

describe('bufferFactorsOf: bytes as int literals and int props, multiplied', () => {
  const props = manifestOf(grid('')).api.props;

  it('reads literals and int props in order', () => {
    const outcome = bufferFactorsOf('columns*rows*2', props);
    expect('factors' in outcome && outcome.factors.map((factor) => factor.text)).toEqual(['columns', 'rows', '2']);
  });

  it('allows spaces around a factor', () => {
    expect('factors' in bufferFactorsOf(' columns * 4 ', props)).toBe(true);
  });

  it.each([
    ['columns**rows', ''],
    ['columns*', ''],
    ['title', 'title'],
    ['width', 'width'],
    ['-4', '-4'],
    ['2.5', '2.5'],
  ])("refuses '%s', naming the factor '%s'", (bytes, bad) => {
    expect(bufferFactorsOf(bytes, props)).toEqual({ bad });
  });
});

describe('the schema pass holds each <buffer> rule at the attribute at fault', () => {
  it('validates a well-formed buffer clean', () => {
    expect(diagnosticsOf(grid('    <buffer name="cells" bytes="columns*rows" />'))).toEqual([]);
  });

  it('refuses a missing bytes, naming the attribute', () => {
    const d = onlyDiagnostic(grid('    <buffer name="cells" />'));
    expect(d).toMatchObject({ code: DIAGNOSTIC_CODES.MISSING_REQUIRED, line: 6, offendingText: 'bytes' });
  });

  it('refuses an empty bytes', () => {
    expect(onlyDiagnostic(grid('    <buffer name="cells" bytes=" " />')).code).toBe(DIAGNOSTIC_CODES.MISSING_REQUIRED);
  });

  it('refuses an unknown factor, listing the int props the author may have meant', () => {
    const d = onlyDiagnostic(grid('    <buffer name="cells" bytes="cols*rows" />'));
    expect(d).toMatchObject({ code: DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION, offendingText: 'cols*rows' });
    expect(d.message).toContain("factor 'cols'");
    expect(d.message).toContain("'columns', 'rows'");
  });

  it('refuses a factor naming a prop that is not int', () => {
    const d = onlyDiagnostic(grid('    <buffer name="cells" bytes="title" />'));
    expect(d.code).toBe(DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION);
    expect(d.message).toContain(`names prop 'title' of type="string", not int`);
  });

  it('refuses an empty factor', () => {
    const d = onlyDiagnostic(grid('    <buffer name="cells" bytes="columns**rows" />'));
    expect(d.code).toBe(DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION);
    expect(d.message).toContain('empty factor');
  });

  it('refuses a name that is not a C++ identifier, or is a keyword', () => {
    expect(onlyDiagnostic(grid('    <buffer name="2cells" bytes="8" />')).code).toBe(
      DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
    );
    expect(onlyDiagnostic(grid('    <buffer name="class" bytes="8" />')).code).toBe(
      DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
    );
  });

  it('refuses a name declared twice, at the second', () => {
    const d = onlyDiagnostic(grid('    <buffer name="cells" bytes="8" />\n    <buffer name="cells" bytes="4" />'));
    expect(d).toMatchObject({ code: DIAGNOSTIC_CODES.DUPLICATE_NAME, line: 7 });
  });

  it('refuses a buffer on a widget with no class of its own', () => {
    const xml =
      '<widget name="wd_grid">\n  <api>\n    <prop name="columns" type="int" default="8" />\n' +
      '    <buffer name="cells" bytes="columns" />\n  </api>\n' +
      '  <view><u8g2gl_box name="b" x="0" y="0" width="10" height="10" /></view>\n</widget>\n';
    const d = onlyDiagnostic(xml);
    expect(d).toMatchObject({ code: DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION, line: 4 });
    expect(d.message).toContain('no C++ class of its own');
  });

  it.each(['0.4', '0.5', '0.6'])('tells a %s project to declare 0.7, once per <buffer>, and judges nothing else', (schema) => {
    const found = diagnosticsOf(grid('    <buffer name="cells" bytes="nope" />'), schema);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ code: DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED, line: 6, column: 5 });
  });
});

// --- Realisation: each instance sized from its own props ---

const GLOBALS = '<globals></globals>';

/** A project with one widget, `wd_t`, declaring `buffer`, placed with `attributes`. */
function model(buffer: string, attributes = '', props = ''): ProjectModel {
  const widget = parseWidgetManifestFile(
    `<widget name="wd_t" extends="u8g2gl_obj"><api>${props}${buffer}</api></widget>`,
    'widgets/wd_t/wd_t.xml',
  ).value!;
  const screen = parseScreenFile(
    `<screen name="home"><view><wd_t name="t" x="0" y="0" width="10" height="10" ${attributes} /></view></screen>`,
    'screens/screen_home.xml',
  ).value!;
  return {
    project: parseProjectFile(
      '<u8g2gl schema="0.7" name="t" version="1.0.0"><targets><target name="p" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></targets></u8g2gl>',
      'u8g2gl.xml',
    ).value!,
    globals: parseGlobalsFile(GLOBALS, 'globals.xml').value!,
    screens: [screen],
    manifests: frameworkRegistry([widget]),
    catalogue: CATALOGUE,
    loadDiagnostics: [],
    hasProjectManifest: true,
  };
}

const unsized = (diagnostics: readonly Diagnostic[]): readonly Diagnostic[] =>
  diagnostics.filter((diagnostic) => diagnostic.code === DIAGNOSTIC_CODES.UNSIZED_DATA);

describe('an instance buffer that cannot be sized is refused by generate, at the instance', () => {
  const buffer = '<buffer name="cells" bytes="n*2" />';
  const props = '<prop name="n" type="int" />';

  it('names the element, the instance and the buffer', () => {
    const found = unsized(generate({ ...model(buffer, '', props), generatorVersion: '0.0.0-test' }).diagnostics);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: 'error', file: 'screens/screen_home.xml' });
    expect(found[0]?.message).toContain(`<wd_t> 't' <buffer name="cells">: its bytes cannot be sized`);
  });

  it('is a warning in validate, as the other realisation refusals are', () => {
    const found = unsized(checkProject(model(buffer, '', props), 'warning').diagnostics);
    expect(found.map((diagnostic) => diagnostic.severity)).toEqual(['warning']);
  });

  it("generates the instance's array from its own value, attached after its setters", () => {
    const result = generate({ ...model(buffer, 'n="5"', props), generatorVersion: '0.0.0-test' });
    expect(result.errors, JSON.stringify(result.diagnostics)).toBe(0);
    const unit = result.files.find((file) => file.path === 'ui_screen_home.cpp')!.content;
    expect(unit).toContain('// t <buffer name="cells">: n 5 × 2 = 10 bytes');
    expect(unit).toContain('alignas(4) static uint8_t ui_buffer_t_cells[10];');
    const init = unit.slice(unit.indexOf('void ui_screen_home_init() {')).split('\n');
    const setter = init.findIndex((line) => line.includes('ui_obj_t.set_n(5);'));
    const attach = init.findIndex((line) => line.includes('ui_obj_t.attach_buffer(0, ui_buffer_t_cells, sizeof(ui_buffer_t_cells));'));
    expect(setter).toBeGreaterThan(0);
    expect(attach).toBeGreaterThan(setter);
  });

  it('declares no array, and attaches nothing, for a buffer of 0 bytes', () => {
    const result = generate({ ...model(buffer, 'n="0"', props), generatorVersion: '0.0.0-test' });
    const unit = result.files.find((file) => file.path === 'ui_screen_home.cpp')!.content;
    expect(unit).not.toContain('static uint8_t ui_buffer_t_cells');
    expect(unit).not.toContain('attach_buffer(');
  });

  it('generates two buffers of one instance side by side, in declaration order', () => {
    const result = generate({
      ...model('<buffer name="a" bytes="1" /><buffer name="b" bytes="2" />', '', ''),
      generatorVersion: '0.0.0-test',
    });
    expect(result.errors, JSON.stringify(result.diagnostics)).toBe(0);
    const unit = result.files.find((file) => file.path === 'ui_screen_home.cpp')!.content;
    expect(unit.indexOf('attach_buffer(0, ui_buffer_t_a')).toBeLessThan(unit.indexOf('attach_buffer(1, ui_buffer_t_b'));
  });
});
